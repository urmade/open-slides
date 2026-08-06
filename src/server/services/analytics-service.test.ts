import { describe, expect, it } from "vitest";

import { type AnalyticsEvent, AnalyticsEventSchema } from "@/domain/entities";
import type { AnalyticsEventRepository } from "@/server/ports/analytics-events";
import { PermissionDeniedError } from "@/server/ports/errors";
import type { OrganizationRepository } from "@/server/ports/organizations";

import { AnalyticsService } from "./analytics-service";

const NOW = new Date("2026-08-06T12:00:00.000Z");
const actor = { userId: "user-ada" };

function event(input: {
  id: string;
  actorId: string;
  organizationId?: string;
  occurredAt: string;
  name: AnalyticsEvent["name"];
  properties: Record<string, unknown>;
}): AnalyticsEvent {
  return AnalyticsEventSchema.parse({
    ...input,
    organizationId: input.organizationId ?? "org-test",
  });
}

function harness(initialEvents: AnalyticsEvent[] = []) {
  const events = [...initialEvents];
  const eventRepository: AnalyticsEventRepository = {
    appendAnalyticsEvent: async (next) => {
      events.push(next);
      return next;
    },
    listAnalyticsEvents: async (options = {}) =>
      events.filter(
        (candidate) =>
          (options.organizationId === undefined ||
            candidate.organizationId === options.organizationId) &&
          (options.actorId === undefined || candidate.actorId === options.actorId) &&
          (options.name === undefined || candidate.name === options.name),
      ),
  };
  const organizations = {
    getOrganizationMembership: async (organizationId: string, userId: string) =>
      organizationId === "org-test" && userId === actor.userId
        ? {
            organizationId,
            userId,
            role: "member" as const,
            createdAt: "2026-01-01T00:00:00.000Z",
          }
        : null,
  } as unknown as OrganizationRepository;
  let nextId = 0;
  const service = new AnalyticsService(
    { events: eventRepository, organizations },
    {
      clock: () => NOW,
      idFactory: () => `event-${++nextId}`,
    },
  );
  return { events, service };
}

describe("AnalyticsService", () => {
  it("records typed server-authoritative events without accepting content fields", async () => {
    const { events, service } = harness();

    await service.record({
      actor,
      organizationId: "org-test",
      name: "deck.created",
      properties: {
        deckId: "deck-test",
        source: "blank",
        slideCount: 3,
      },
    });

    expect(events[0]).toMatchObject({
      actorId: actor.userId,
      organizationId: "org-test",
      name: "deck.created",
      properties: { deckId: "deck-test", source: "blank", slideCount: 3 },
    });
    expect(() =>
      AnalyticsEventSchema.parse({
        ...events[0],
        properties: {
          deckId: "deck-test",
          source: "blank",
          slideCount: 3,
          prompt: "private prompt contents",
        },
      }),
    ).toThrow();
  });

  it("aggregates organization activity, generation, exports, and theme popularity", async () => {
    const { service } = harness([
      event({
        id: "event-1",
        actorId: "user-ada",
        occurredAt: "2026-08-06T11:00:00.000Z",
        name: "generation.completed",
        properties: {
          jobId: "job-1",
          deckId: "deck-1",
          themeId: "theme-a",
          slideCount: 6,
        },
      }),
      event({
        id: "event-2",
        actorId: "user-grace",
        occurredAt: "2026-07-28T12:00:00.000Z",
        name: "generation.completed",
        properties: {
          jobId: "job-2",
          deckId: "deck-2",
          themeId: "theme-b",
          slideCount: 8,
        },
      }),
      event({
        id: "event-3",
        actorId: "user-ada",
        occurredAt: "2026-08-06T11:10:00.000Z",
        name: "export.completed",
        properties: { exportId: "export-1", deckId: "deck-1", format: "pptx" },
      }),
      event({
        id: "event-4",
        actorId: "user-ada",
        occurredAt: "2026-08-06T11:20:00.000Z",
        name: "theme.applied",
        properties: { deckId: "deck-1", themeId: "theme-a", previousThemeId: null },
      }),
      event({
        id: "event-5",
        actorId: "user-grace",
        occurredAt: "2026-07-28T12:10:00.000Z",
        name: "theme.applied",
        properties: {
          deckId: "deck-2",
          themeId: "theme-a",
          previousThemeId: "theme-b",
        },
      }),
      event({
        id: "event-old",
        actorId: "user-charles",
        occurredAt: "2026-06-01T00:00:00.000Z",
        name: "deck.opened",
        properties: { deckId: "deck-old", revision: 1 },
      }),
      event({
        id: "event-other-org-generation",
        actorId: "user-outsider",
        organizationId: "org-other",
        occurredAt: "2026-08-06T11:30:00.000Z",
        name: "generation.completed",
        properties: {
          jobId: "job-other",
          deckId: "deck-other",
          themeId: "theme-other",
          slideCount: 100,
        },
      }),
      event({
        id: "event-other-org-export",
        actorId: "user-outsider",
        organizationId: "org-other",
        occurredAt: "2026-08-06T11:31:00.000Z",
        name: "export.completed",
        properties: { exportId: "export-other", deckId: "deck-other", format: "pdf" },
      }),
      event({
        id: "event-other-org-theme",
        actorId: "user-outsider",
        organizationId: "org-other",
        occurredAt: "2026-08-06T11:32:00.000Z",
        name: "theme.applied",
        properties: {
          deckId: "deck-other",
          themeId: "theme-other",
          previousThemeId: null,
        },
      }),
    ]);

    await expect(
      service.organizationInsights({ actor, organizationId: "org-test" }),
    ).resolves.toEqual({
      organizationId: "org-test",
      dailyActiveUsers: 1,
      monthlyActiveUsers: 2,
      decksGenerated: 2,
      slidesGenerated: 14,
      exportsByFormat: { pptx: 1, pdf: 0, html: 0 },
      themePopularity: [{ themeId: "theme-a", count: 2 }],
      generatedAt: NOW.toISOString(),
    });
  });

  it("requires organization membership for aggregate queries", async () => {
    const { service } = harness();
    await expect(
      service.organizationInsights({
        actor: { userId: "user-outsider" },
        organizationId: "org-test",
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
  });
});
