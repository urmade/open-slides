import { z } from "zod";

import { DeckDocumentV1Schema } from "@/domain/deck-document";
import { DeckVisibilitySchema, EntityIdSchema } from "@/domain/entities";

const TitleSchema = z.string().trim().min(1).max(500);
const DescriptionSchema = z.string().trim().min(1).max(2_000).nullable();
const MessageSchema = z.string().trim().min(1).max(500).nullable();

export const CreateDeckRequestSchema = z
  .object({
    title: TitleSchema,
    description: DescriptionSchema.optional(),
    visibility: DeckVisibilitySchema.default("private"),
    organizationId: EntityIdSchema.nullable().optional(),
    themeId: EntityIdSchema.nullable().optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.visibility === "organization" && !input.organizationId) {
      context.addIssue({
        code: "custom",
        message: "Organization-visible decks require an organizationId",
        path: ["organizationId"],
      });
    }
  });

export const UpdateDeckRequestSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    title: TitleSchema.optional(),
    description: DescriptionSchema.optional(),
    visibility: DeckVisibilitySchema.optional(),
    organizationId: EntityIdSchema.nullable().optional(),
    themeId: EntityIdSchema.nullable().optional(),
    document: DeckDocumentV1Schema.optional(),
    message: MessageSchema.optional(),
  })
  .strict()
  .refine(
    (input) =>
      input.title !== undefined ||
      input.description !== undefined ||
      input.visibility !== undefined ||
      input.organizationId !== undefined ||
      input.themeId !== undefined ||
      input.document !== undefined,
    {
      message: "At least one deck field must be updated",
    },
  );

export const DeleteDeckRequestSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
  })
  .strict();

export const DuplicateDeckRequestSchema = z
  .object({
    title: TitleSchema.optional(),
  })
  .strict();

export type CreateDeckRequest = z.infer<typeof CreateDeckRequestSchema>;
export type UpdateDeckRequest = z.infer<typeof UpdateDeckRequestSchema>;
