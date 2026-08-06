import { randomUUID } from "node:crypto";

import {
  type AnalyticsEvent,
  type AnalyticsEventName,
  type AnalyticsEventProperties,
  AnalyticsEventSchema,
  type ExportFormat,
} from "@/domain/entities";
import type { AnalyticsEventRepository } from "@/server/ports/analytics-events";
import { PermissionDeniedError } from "@/server/ports/errors";
import type { OrganizationRepository } from "@/server/ports/organizations";

import type { ActorContext } from "./actor-context";
import type { Clock } from "./deck-service";

const DAY_MS = 24 * 60 * 60 * 1_000;
const MONTH_MS = 30 * DAY_MS;

export type OrganizationInsights = {
  organizationId: string;
  dailyActiveUsers: number;
  monthlyActiveUsers: number;
  decksGenerated: number;
  slidesGenerated: number;
  exportsByFormat: Record<ExportFormat, number>;
  themePopularity: Array<{ themeId: string; count: number }>;
  generatedAt: string;
};

export type AnalyticsRecorder = Pick<AnalyticsService, "record">;

export class AnalyticsService {
  private readonly clock: Clock;
  private readonly createId: () => string;

  constructor(
    private readonly repositories: {
      events: AnalyticsEventRepository;
      organizations: OrganizationRepository;
    },
    options: { clock?: Clock; idFactory?: () => string } = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.createId = options.idFactory ?? (() => `event-${randomUUID()}`);
  }

  async record<Name extends AnalyticsEventName>(input: {
    actor: ActorContext;
    organizationId: string | null;
    name: Name;
    properties: AnalyticsEventProperties<Name>;
  }): Promise<AnalyticsEvent> {
    const event = AnalyticsEventSchema.parse({
      id: this.createId(),
      actorId: input.actor.userId,
      organizationId: input.organizationId,
      name: input.name,
      properties: input.properties,
      occurredAt: this.clock().toISOString(),
    });
    return this.repositories.events.appendAnalyticsEvent(event);
  }

  async organizationInsights(input: {
    actor: ActorContext;
    organizationId: string;
  }): Promise<OrganizationInsights> {
    const membership = await this.repositories.organizations.getOrganizationMembership(
      input.organizationId,
      input.actor.userId,
    );
    if (!membership) {
      throw new PermissionDeniedError("view_insights", input.organizationId);
    }

    const now = this.clock();
    const nowMs = now.getTime();
    const events = (
      await this.repositories.events.listAnalyticsEvents({
        organizationId: input.organizationId,
      })
    ).filter((event) => Date.parse(event.occurredAt) <= nowMs);
    const dailyActors = new Set<string>();
    const monthlyActors = new Set<string>();
    const exportsByFormat: Record<ExportFormat, number> = {
      pptx: 0,
      pdf: 0,
      html: 0,
    };
    const themes = new Map<string, number>();
    let decksGenerated = 0;
    let slidesGenerated = 0;

    for (const event of events) {
      const occurredAt = Date.parse(event.occurredAt);
      if (event.actorId && occurredAt >= nowMs - MONTH_MS) {
        monthlyActors.add(event.actorId);
        if (occurredAt >= nowMs - DAY_MS) {
          dailyActors.add(event.actorId);
        }
      }
      if (event.name === "generation.completed") {
        decksGenerated += 1;
        slidesGenerated += event.properties.slideCount;
      } else if (event.name === "export.completed") {
        exportsByFormat[event.properties.format] += 1;
      } else if (event.name === "theme.applied") {
        themes.set(event.properties.themeId, (themes.get(event.properties.themeId) ?? 0) + 1);
      }
    }

    return {
      organizationId: input.organizationId,
      dailyActiveUsers: dailyActors.size,
      monthlyActiveUsers: monthlyActors.size,
      decksGenerated,
      slidesGenerated,
      exportsByFormat,
      themePopularity: [...themes.entries()]
        .map(([themeId, count]) => ({ themeId, count }))
        .toSorted(
          (left, right) => right.count - left.count || left.themeId.localeCompare(right.themeId),
        ),
      generatedAt: now.toISOString(),
    };
  }
}
