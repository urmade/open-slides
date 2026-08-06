import { z } from "zod";

import { DeckVisibilitySchema, EntityIdSchema } from "@/domain/entities";

export const CreateGenerationJobRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    prompt: z.string().trim().min(1).max(100_000),
    themeId: EntityIdSchema,
    pageCount: z.number().int().min(3).max(12),
    idempotencyKey: z.string().trim().min(8).max(200),
    coverAssetId: EntityIdSchema.nullable().optional(),
    visibility: DeckVisibilitySchema.default("private"),
    organizationId: EntityIdSchema.nullable().optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.visibility === "organization" && !input.organizationId) {
      context.addIssue({
        code: "custom",
        message: "Organization-visible generation requires an organizationId",
        path: ["organizationId"],
      });
    }
  });

export type CreateGenerationJobRequest = z.infer<typeof CreateGenerationJobRequestSchema>;
