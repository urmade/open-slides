import { z } from "zod";

import {
  DeckCollaboratorRoleSchema,
  DeckVisibilitySchema,
  EntityIdSchema,
} from "@/domain/entities";

export const UpdateSharingVisibilityRequestSchema = z
  .object({
    visibility: DeckVisibilitySchema,
    organizationId: EntityIdSchema.nullable().optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.visibility === "organization" && !input.organizationId) {
      context.addIssue({
        code: "custom",
        message: "Organization visibility requires an organization",
        path: ["organizationId"],
      });
    }
  });

export const UpsertCollaboratorRequestSchema = z
  .object({
    email: z.string().trim().email().max(320),
    role: DeckCollaboratorRoleSchema,
  })
  .strict();
