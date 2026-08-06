import { randomUUID } from "node:crypto";

import type { DeckVisibility, GenerationJob } from "@/domain/entities";
import type { DeckGenerator } from "@/server/ports/deck-generator";
import {
  DuplicateEntityError,
  IdempotencyConflictError,
  PermissionDeniedError,
} from "@/server/ports/errors";
import type { GenerationJobRepository } from "@/server/ports/generation-jobs";

import type { ActorContext } from "./actor-context";
import type { AnalyticsRecorder } from "./analytics-service";
import type { DeckService } from "./deck-service";
import type { LibraryService } from "./library-service";

export type CreateGenerationJobInput = {
  actor: ActorContext;
  title: string;
  prompt: string;
  themeId: string;
  pageCount: number;
  idempotencyKey: string;
  coverAssetId?: string | null;
  visibility: DeckVisibility;
  organizationId?: string | null;
};

export type CreateGenerationJobResult = {
  job: GenerationJob;
  created: boolean;
};

type GenerationIdFactory = () => string;
type GenerationClock = () => Date;

function sameRequest(job: GenerationJob, input: CreateGenerationJobInput): boolean {
  return (
    job.title === input.title.trim() &&
    job.prompt === input.prompt.trim() &&
    job.themeId === input.themeId &&
    job.pageCount === input.pageCount &&
    job.coverAssetId === (input.coverAssetId ?? null) &&
    job.visibility === input.visibility &&
    job.organizationId === (input.organizationId ?? null)
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.slice(0, 10_000);
  }
  return "Deck generation failed";
}

export class GenerationService {
  private readonly clock: GenerationClock;
  private readonly createId: GenerationIdFactory;

  constructor(
    private readonly dependencies: {
      deckGenerator: DeckGenerator;
      decks: DeckService;
      jobs: GenerationJobRepository;
      library: LibraryService;
      analytics?: AnalyticsRecorder;
    },
    options: {
      clock?: GenerationClock;
      idFactory?: GenerationIdFactory;
    } = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.createId = options.idFactory ?? (() => `job-${randomUUID()}`);
  }

  async createJob(input: CreateGenerationJobInput): Promise<CreateGenerationJobResult> {
    const normalized = {
      ...input,
      title: input.title.trim(),
      prompt: input.prompt.trim(),
      idempotencyKey: input.idempotencyKey.trim(),
      organizationId: input.organizationId ?? null,
      coverAssetId: input.coverAssetId ?? null,
    };
    const existing = await this.dependencies.jobs.getGenerationJobByIdempotencyKey(
      input.actor.userId,
      normalized.idempotencyKey,
    );
    if (existing) {
      if (!sameRequest(existing, normalized)) {
        throw new IdempotencyConflictError(normalized.idempotencyKey);
      }
      return { job: existing, created: false };
    }

    if (normalized.visibility === "organization" && !normalized.organizationId) {
      throw new RangeError("Organization-visible generation requires an organizationId");
    }
    if (normalized.organizationId) {
      await this.dependencies.library.requireOrganizationMembership(
        input.actor,
        normalized.organizationId,
      );
    }
    const resourceOrganizationId =
      normalized.visibility === "organization" ? normalized.organizationId : undefined;
    const theme = await this.dependencies.library.requireTheme(
      input.actor,
      normalized.themeId,
      resourceOrganizationId,
    );
    if (normalized.coverAssetId) {
      await this.dependencies.library.requireAsset(
        input.actor,
        normalized.coverAssetId,
        resourceOrganizationId,
      );
    }

    const now = this.clock().toISOString();
    const queued: GenerationJob = {
      id: this.createId(),
      actorId: input.actor.userId,
      organizationId: normalized.organizationId,
      title: normalized.title,
      deckId: null,
      resultRevision: null,
      prompt: normalized.prompt,
      themeId: normalized.themeId,
      coverAssetId: normalized.coverAssetId,
      pageCount: normalized.pageCount,
      visibility: normalized.visibility,
      idempotencyKey: normalized.idempotencyKey,
      status: "queued",
      error: null,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      completedAt: null,
    };

    try {
      await this.dependencies.jobs.createGenerationJob(queued);
    } catch (error) {
      if (!(error instanceof DuplicateEntityError)) {
        throw error;
      }
      const raced = await this.dependencies.jobs.getGenerationJobByIdempotencyKey(
        input.actor.userId,
        normalized.idempotencyKey,
      );
      if (!raced || !sameRequest(raced, normalized)) {
        throw new IdempotencyConflictError(normalized.idempotencyKey);
      }
      return { job: raced, created: false };
    }

    const startedAt = this.clock().toISOString();
    await this.dependencies.jobs.updateGenerationJob(queued.id, {
      status: "running",
      updatedAt: startedAt,
      startedAt,
    });
    await this.dependencies.analytics?.record({
      actor: input.actor,
      organizationId: queued.organizationId ?? input.actor.organizationId ?? null,
      name: "generation.started",
      properties: {
        jobId: queued.id,
        themeId: queued.themeId,
        requestedSlideCount: queued.pageCount,
      },
    });

    try {
      const generated = await this.dependencies.deckGenerator.generate({
        title: normalized.title,
        prompt: normalized.prompt,
        pageCount: normalized.pageCount,
        theme,
        coverAssetId: normalized.coverAssetId,
      });
      const result = await this.dependencies.decks.createDeck({
        actor: input.actor,
        title: normalized.title,
        description: normalized.prompt.slice(0, 2_000),
        visibility: normalized.visibility,
        organizationId: normalized.organizationId,
        themeId: normalized.themeId,
        document: generated.document,
        message: `Generated with ${generated.generatorVersion} · ${generated.guidanceVersion}`,
        source: "generated",
      });
      const completedAt = this.clock().toISOString();
      const job = await this.dependencies.jobs.updateGenerationJob(queued.id, {
        status: "succeeded",
        updatedAt: completedAt,
        deckId: result.deck.id,
        resultRevision: result.deck.currentRevision,
        error: null,
        completedAt,
      });
      await this.dependencies.analytics?.record({
        actor: input.actor,
        organizationId: job.organizationId ?? input.actor.organizationId ?? null,
        name: "generation.completed",
        properties: {
          jobId: job.id,
          deckId: result.deck.id,
          themeId: job.themeId,
          slideCount: generated.document.pages.length,
        },
      });
      return { job, created: true };
    } catch (error) {
      const completedAt = this.clock().toISOString();
      const job = await this.dependencies.jobs.updateGenerationJob(queued.id, {
        status: "failed",
        updatedAt: completedAt,
        error: errorMessage(error),
        completedAt,
      });
      await this.dependencies.analytics?.record({
        actor: input.actor,
        organizationId: job.organizationId ?? input.actor.organizationId ?? null,
        name: "generation.failed",
        properties: {
          jobId: job.id,
          themeId: job.themeId,
        },
      });
      return { job, created: true };
    }
  }

  async getJob(input: { actor: ActorContext; jobId: string }): Promise<GenerationJob> {
    const job = await this.dependencies.jobs.getGenerationJobById(input.jobId);
    if (!job || job.actorId !== input.actor.userId) {
      throw new PermissionDeniedError("view", input.jobId);
    }
    return job;
  }
}
