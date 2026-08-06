import type { GenerationJob } from "@/domain/entities";

export type GenerationJobPatch = Pick<GenerationJob, "status" | "updatedAt"> &
  Partial<Pick<GenerationJob, "deckId" | "resultRevision" | "error" | "startedAt" | "completedAt">>;

export interface GenerationJobRepository {
  createGenerationJob(job: GenerationJob): Promise<GenerationJob>;
  getGenerationJobById(id: string): Promise<GenerationJob | null>;
  getGenerationJobByIdempotencyKey(
    actorId: string,
    idempotencyKey: string,
  ): Promise<GenerationJob | null>;
  updateGenerationJob(id: string, patch: GenerationJobPatch): Promise<GenerationJob>;
}
