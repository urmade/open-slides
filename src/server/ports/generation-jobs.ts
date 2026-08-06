import type { GenerationJob } from "@/domain/entities";

export type GenerationJobPatch = Pick<GenerationJob, "status" | "updatedAt"> &
  Partial<Pick<GenerationJob, "deckId" | "error" | "completedAt">>;

export interface GenerationJobRepository {
  createGenerationJob(job: GenerationJob): Promise<GenerationJob>;
  getGenerationJobById(id: string): Promise<GenerationJob | null>;
  updateGenerationJob(id: string, patch: GenerationJobPatch): Promise<GenerationJob>;
}
