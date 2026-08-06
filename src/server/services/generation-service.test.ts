import { describe, expect, it, vi } from "vitest";

import type { DeckDocumentV1 } from "@/domain/deck-document";
import type { GenerationJob, Theme } from "@/domain/entities";
import type { DeckGenerator } from "@/server/ports/deck-generator";
import { DuplicateEntityError, IdempotencyConflictError } from "@/server/ports/errors";
import type { GenerationJobPatch, GenerationJobRepository } from "@/server/ports/generation-jobs";

import type { DeckService } from "./deck-service";
import { GenerationService } from "./generation-service";
import type { LibraryService } from "./library-service";

const actor = { userId: "user-test", organizationId: "org-test" };
const timestamp = "2026-04-01T00:00:00.000Z";
const document: DeckDocumentV1 = {
  schemaVersion: 1,
  pages: [
    { id: "page-cover", template: "cover", title: "Generated", notes: "" },
    { id: "page-close", template: "closing", title: "Next", notes: "" },
    {
      id: "page-points",
      template: "bullets",
      title: "Points",
      items: [{ text: "One" }],
      notes: "",
    },
  ],
};
const theme: Theme = {
  id: "theme-test",
  organizationId: null,
  name: "Test theme",
  description: null,
  tokens: {
    palette: { bg: "#fff", text: "#111", accent: "#f50" },
    fonts: { display: "Georgia", body: "Arial" },
    typeScale: { hero: 120, body: 32 },
    radius: 8,
  },
  isDefault: true,
  createdAt: timestamp,
  updatedAt: timestamp,
};

class MemoryGenerationJobs implements GenerationJobRepository {
  jobs: GenerationJob[] = [];

  async createGenerationJob(job: GenerationJob): Promise<GenerationJob> {
    if (
      this.jobs.some(
        (candidate) =>
          candidate.actorId === job.actorId && candidate.idempotencyKey === job.idempotencyKey,
      )
    ) {
      throw new DuplicateEntityError("GenerationJob", job.id);
    }
    this.jobs.push(job);
    return job;
  }

  async getGenerationJobById(id: string): Promise<GenerationJob | null> {
    return this.jobs.find((job) => job.id === id) ?? null;
  }

  async getGenerationJobByIdempotencyKey(
    actorId: string,
    idempotencyKey: string,
  ): Promise<GenerationJob | null> {
    return (
      this.jobs.find((job) => job.actorId === actorId && job.idempotencyKey === idempotencyKey) ??
      null
    );
  }

  async updateGenerationJob(id: string, patch: GenerationJobPatch): Promise<GenerationJob> {
    const index = this.jobs.findIndex((job) => job.id === id);
    const current = this.jobs[index];
    if (!current) {
      throw new Error("Missing job");
    }
    const updated = { ...current, ...patch };
    this.jobs[index] = updated;
    return updated;
  }
}

function harness(generator?: DeckGenerator) {
  const jobs = new MemoryGenerationJobs();
  const deckGenerator: DeckGenerator = generator ?? {
    generate: vi.fn().mockResolvedValue({
      document,
      guidanceVersion: "guidance-v1",
      generatorVersion: "generator-v1",
    }),
  };
  const createDeck = vi.fn().mockResolvedValue({
    deck: {
      id: "deck-generated",
      ownerId: actor.userId,
      organizationId: null,
      title: "Generated title",
      description: "Prompt",
      visibility: "private",
      themeId: theme.id,
      currentRevision: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    },
    revision: {
      id: "revision-generated",
      deckId: "deck-generated",
      revision: 1,
      document,
      createdBy: actor.userId,
      createdAt: timestamp,
      message: null,
    },
  });
  const library = {
    requireOrganizationMembership: vi.fn(),
    requireTheme: vi.fn().mockResolvedValue(theme),
    requireAsset: vi.fn().mockResolvedValue({ id: "asset-cover" }),
  };
  const analytics = {
    record: vi.fn().mockResolvedValue({}),
  };
  let tick = 0;
  const service = new GenerationService(
    {
      deckGenerator,
      decks: { createDeck } as unknown as DeckService,
      jobs,
      library: library as unknown as LibraryService,
      analytics,
    },
    {
      idFactory: () => "job-generated",
      clock: () => new Date(Date.parse(timestamp) + tick++ * 1_000),
    },
  );
  return { analytics, createDeck, deckGenerator, jobs, library, service };
}

const input = {
  actor,
  title: "Generated title",
  prompt: "Prompt with enough detail to make a useful deck.",
  themeId: theme.id,
  coverAssetId: "asset-cover",
  pageCount: 6,
  idempotencyKey: "generation-key-001",
  visibility: "private" as const,
};

describe("GenerationService", () => {
  it("persists statuses, selected resources, and the resulting revision", async () => {
    const { createDeck, deckGenerator, jobs, library, service } = harness();
    const result = await service.createJob(input);

    expect(result).toMatchObject({
      created: true,
      job: {
        status: "succeeded",
        deckId: "deck-generated",
        resultRevision: 1,
        themeId: theme.id,
        coverAssetId: "asset-cover",
      },
    });
    expect(library.requireTheme).toHaveBeenCalledWith(actor, theme.id, undefined);
    expect(library.requireAsset).toHaveBeenCalledWith(actor, "asset-cover", undefined);
    expect(deckGenerator.generate).toHaveBeenCalledWith(
      expect.objectContaining({ theme, coverAssetId: "asset-cover", pageCount: 6 }),
    );
    expect(createDeck).toHaveBeenCalledWith(
      expect.objectContaining({ themeId: theme.id, document }),
    );
    expect(jobs.jobs).toHaveLength(1);
  });

  it("replays identical idempotency keys without generating another deck", async () => {
    const { analytics, createDeck, deckGenerator, service } = harness();
    const first = await service.createJob(input);
    const replay = await service.createJob(input);

    expect(replay).toEqual({ job: first.job, created: false });
    expect(deckGenerator.generate).toHaveBeenCalledTimes(1);
    expect(createDeck).toHaveBeenCalledTimes(1);
    expect(analytics.record).toHaveBeenCalledTimes(2);
    expect(analytics.record).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "generation.completed",
        organizationId: "org-test",
      }),
    );
  });

  it("rejects a reused key with a different request", async () => {
    const { service } = harness();
    await service.createJob(input);

    await expect(
      service.createJob({ ...input, prompt: "A different brief" }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  it("records generator failures and leaves the job retryable with a new key", async () => {
    const { jobs, service } = harness({
      generate: vi.fn().mockRejectedValue(new Error("Generator unavailable")),
    });
    const result = await service.createJob({ ...input, idempotencyKey: "generation-key-fail" });

    expect(result.job).toMatchObject({
      status: "failed",
      deckId: null,
      resultRevision: null,
      error: "Generator unavailable",
    });
    await expect(service.getJob({ actor, jobId: result.job.id })).resolves.toEqual(jobs.jobs[0]);
  });
});
