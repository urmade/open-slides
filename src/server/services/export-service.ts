import { randomUUID } from "node:crypto";

import type { DeckMetadata, ExportFormat, ExportRecord } from "@/domain/entities";
import type { DeckRepository } from "@/server/ports/decks";
import { EntityNotFoundError, PermissionDeniedError } from "@/server/ports/errors";
import type { ExportRecordRepository } from "@/server/ports/export-records";

import type { ActorContext } from "./actor-context";
import type { AnalyticsRecorder } from "./analytics-service";
import type { DeckPermissionService } from "./deck-permission-service";
import type { Clock } from "./deck-service";

export type ExportIdFactory = () => string;

function defaultIdFactory(): string {
  return `export-${randomUUID()}`;
}

function normalizedError(error: string | undefined): string {
  const value = error?.trim();
  return (value || "Browser export failed").slice(0, 10_000);
}

export class ExportService {
  private readonly decks: DeckRepository;
  private readonly exports: ExportRecordRepository;
  private readonly permissions: DeckPermissionService;
  private readonly clock: Clock;
  private readonly createId: ExportIdFactory;
  private readonly analytics?: AnalyticsRecorder;

  constructor(
    repositories: {
      decks: DeckRepository;
      exports: ExportRecordRepository;
    },
    permissions: DeckPermissionService,
    options: { analytics?: AnalyticsRecorder; clock?: Clock; idFactory?: ExportIdFactory } = {},
  ) {
    this.decks = repositories.decks;
    this.exports = repositories.exports;
    this.permissions = permissions;
    this.clock = options.clock ?? (() => new Date());
    this.createId = options.idFactory ?? defaultIdFactory;
    this.analytics = options.analytics;
  }

  async startExport(input: {
    actor: ActorContext;
    deckId: string;
    format: ExportFormat;
  }): Promise<ExportRecord> {
    const deck = await this.requireDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "export");
    const record: ExportRecord = {
      id: this.createId(),
      deckId: deck.id,
      deckRevision: deck.currentRevision,
      actorId: input.actor.userId,
      format: input.format,
      status: "started",
      error: null,
      createdAt: this.clock().toISOString(),
      completedAt: null,
    };
    const created = await this.exports.createExportRecord(record);
    await this.analytics?.record({
      actor: input.actor,
      organizationId: deck.organizationId ?? input.actor.organizationId ?? null,
      name: "export.started",
      properties: {
        exportId: created.id,
        deckId: created.deckId,
        format: created.format,
      },
    });
    return created;
  }

  async finishExport(input: {
    actor: ActorContext;
    deckId: string;
    exportId: string;
    outcome: "completed" | "failed";
    error?: string;
  }): Promise<ExportRecord> {
    const record = await this.exports.getExportRecordById(input.exportId);
    if (!record) {
      throw new EntityNotFoundError("ExportRecord", input.exportId);
    }
    if (
      record.deckId !== input.deckId ||
      record.actorId !== input.actor.userId ||
      record.status !== "started"
    ) {
      throw new PermissionDeniedError("export", input.deckId);
    }

    const deck = await this.requireDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "export");
    const updated = await this.exports.updateExportRecord(record.id, {
      status: input.outcome,
      error: input.outcome === "failed" ? normalizedError(input.error) : null,
      completedAt: this.clock().toISOString(),
    });
    await this.analytics?.record({
      actor: input.actor,
      organizationId: deck.organizationId ?? input.actor.organizationId ?? null,
      name: input.outcome === "completed" ? "export.completed" : "export.failed",
      properties: {
        exportId: updated.id,
        deckId: updated.deckId,
        format: updated.format,
      },
    });
    return updated;
  }

  private async requireDeck(deckId: string): Promise<DeckMetadata> {
    const deck = await this.decks.getDeckById(deckId);
    if (!deck) {
      throw new EntityNotFoundError("Deck", deckId);
    }
    return deck;
  }
}
