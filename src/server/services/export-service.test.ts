import { describe, expect, it, vi } from "vitest";

import type { DeckMetadata, ExportRecord } from "@/domain/entities";
import type { DeckRepository } from "@/server/ports/decks";
import { PermissionDeniedError } from "@/server/ports/errors";
import type { ExportRecordRepository } from "@/server/ports/export-records";

import type { DeckPermissionService } from "./deck-permission-service";
import { ExportService } from "./export-service";

const deck: DeckMetadata = {
  id: "deck-test",
  ownerId: "user-owner",
  organizationId: null,
  title: "Exportable",
  description: null,
  visibility: "private",
  themeId: null,
  currentRevision: 7,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: null,
};

function createHarness() {
  const records = new Map<string, ExportRecord>();
  const requireCapability = vi.fn().mockResolvedValue(undefined);
  const decks = {
    getDeckById: vi.fn().mockResolvedValue(deck),
  } as unknown as DeckRepository;
  const exports = {
    createExportRecord: vi.fn(async (record: ExportRecord) => {
      records.set(record.id, record);
      return record;
    }),
    getExportRecordById: vi.fn(async (id: string) => records.get(id) ?? null),
    listExportRecordsForDeck: vi.fn(),
    updateExportRecord: vi.fn(async (id, patch) => {
      const current = records.get(id);
      if (!current) throw new Error("missing");
      const updated = { ...current, ...patch };
      records.set(id, updated);
      return updated;
    }),
  } satisfies ExportRecordRepository;
  let now = Date.parse("2026-04-01T00:00:00.000Z");
  const analytics = { record: vi.fn().mockResolvedValue({}) };
  const service = new ExportService(
    { decks, exports },
    { requireCapability } as unknown as DeckPermissionService,
    {
      idFactory: () => "export-test",
      analytics,
      clock: () => {
        const date = new Date(now);
        now += 1_000;
        return date;
      },
    },
  );
  return { analytics, exports, requireCapability, service };
}

describe("ExportService", () => {
  it.each(["pptx", "pdf", "html"] as const)(
    "records server-owned start and completion telemetry for %s",
    async (format) => {
      const { analytics, exports, requireCapability, service } = createHarness();
      const actor = { userId: "user-owner", organizationId: "org-test" };

      const started = await service.startExport({ actor, deckId: deck.id, format });
      expect(started).toMatchObject({
        actorId: actor.userId,
        deckRevision: 7,
        format,
        status: "started",
        completedAt: null,
      });
      const completed = await service.finishExport({
        actor,
        deckId: deck.id,
        exportId: started.id,
        outcome: "completed",
      });

      expect(completed).toMatchObject({
        status: "completed",
        error: null,
        completedAt: "2026-04-01T00:00:01.000Z",
      });
      expect(requireCapability).toHaveBeenCalledWith(actor, deck, "export");
      expect(exports.updateExportRecord).toHaveBeenCalledTimes(1);
      expect(analytics.record).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "export.completed",
          organizationId: "org-test",
          properties: expect.objectContaining({ format }),
        }),
      );
    },
  );

  it("requires export capability before creating a record", async () => {
    const { exports, requireCapability, service } = createHarness();
    requireCapability.mockRejectedValue(new PermissionDeniedError("export", deck.id));

    await expect(
      service.startExport({
        actor: { userId: "user-other" },
        deckId: deck.id,
        format: "pptx",
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(exports.createExportRecord).not.toHaveBeenCalled();
  });

  it("does not allow another actor to finish a record", async () => {
    const { exports, service } = createHarness();
    const started = await service.startExport({
      actor: { userId: "user-owner" },
      deckId: deck.id,
      format: "html",
    });

    await expect(
      service.finishExport({
        actor: { userId: "user-other" },
        deckId: deck.id,
        exportId: started.id,
        outcome: "failed",
        error: "Nope",
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(exports.updateExportRecord).not.toHaveBeenCalled();
  });
});
