import { z } from "zod";

import { type DeckDocumentV1, DeckDocumentV1Schema } from "./deck-document";
import { DesignSystemTokensSchema } from "./design-system";

export const EntityIdSchema = z.string().trim().min(1).max(128);
export const TimestampSchema = z.string().datetime({ offset: true });

export const UserSchema = z
  .object({
    id: EntityIdSchema,
    email: z.string().trim().email().max(320),
    name: z.string().trim().min(1).max(300),
    avatarUrl: z.string().url().max(2_000).nullable(),
    passportIssuer: z.string().trim().min(1).max(2_000),
    passportSubject: z.string().trim().min(1).max(2_000),
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
  })
  .strict();

export const OrganizationSchema = z
  .object({
    id: EntityIdSchema,
    name: z.string().trim().min(1).max(300),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
  })
  .strict();

export const OrganizationMembershipSchema = z
  .object({
    organizationId: EntityIdSchema,
    userId: EntityIdSchema,
    role: z.enum(["owner", "admin", "member"]),
    createdAt: TimestampSchema,
  })
  .strict();

export const DeckVisibilitySchema = z.enum(["private", "organization"]);
export const DeckCollaboratorRoleSchema = z.enum(["viewer", "editor", "owner"]);

export const DeckMetadataSchema = z
  .object({
    id: EntityIdSchema,
    ownerId: EntityIdSchema,
    organizationId: EntityIdSchema.nullable(),
    title: z.string().trim().min(1).max(500),
    description: z.string().trim().min(1).max(2_000).nullable(),
    visibility: DeckVisibilitySchema,
    themeId: EntityIdSchema.nullable(),
    currentRevision: z.number().int().positive(),
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
    deletedAt: TimestampSchema.nullable(),
  })
  .strict()
  .superRefine((deck, context) => {
    if (deck.visibility === "organization" && deck.organizationId === null) {
      context.addIssue({
        code: "custom",
        message: "Organization-visible decks require an organizationId",
        path: ["organizationId"],
      });
    }
  });

export const DeckRevisionSchema = z
  .object({
    id: EntityIdSchema,
    deckId: EntityIdSchema,
    revision: z.number().int().positive(),
    document: DeckDocumentV1Schema,
    createdBy: EntityIdSchema,
    createdAt: TimestampSchema,
    message: z.string().trim().min(1).max(500).nullable(),
  })
  .strict();

export const DeckCollaboratorSchema = z
  .object({
    deckId: EntityIdSchema,
    userId: EntityIdSchema,
    role: DeckCollaboratorRoleSchema,
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
  })
  .strict();

export const ThemeSchema = z
  .object({
    id: EntityIdSchema,
    organizationId: EntityIdSchema.nullable(),
    name: z.string().trim().min(1).max(300),
    description: z.string().trim().min(1).max(2_000).nullable(),
    tokens: DesignSystemTokensSchema,
    isDefault: z.boolean(),
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
  })
  .strict();

export const AssetSchema = z
  .object({
    id: EntityIdSchema,
    organizationId: EntityIdSchema.nullable(),
    ownerId: EntityIdSchema.nullable(),
    fileName: z.string().trim().min(1).max(500),
    mediaType: z.string().trim().min(1).max(200),
    byteSize: z.number().int().nonnegative(),
    storageKey: z.string().trim().min(1).max(1_000),
    altText: z.string().trim().min(1).max(1_000).nullable(),
    attributionNotes: z.string().trim().min(1).max(2_000).nullable(),
    createdAt: TimestampSchema,
  })
  .strict();

export const GenerationJobSchema = z
  .object({
    id: EntityIdSchema,
    actorId: EntityIdSchema,
    organizationId: EntityIdSchema.nullable(),
    title: z.string().trim().min(1).max(500),
    deckId: EntityIdSchema.nullable(),
    resultRevision: z.number().int().positive().nullable(),
    prompt: z.string().trim().min(1).max(100_000),
    themeId: EntityIdSchema,
    coverAssetId: EntityIdSchema.nullable(),
    pageCount: z.number().int().min(3).max(12),
    visibility: DeckVisibilitySchema,
    idempotencyKey: z.string().trim().min(8).max(200),
    status: z.enum(["queued", "running", "succeeded", "failed"]),
    error: z.string().trim().min(1).max(10_000).nullable(),
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
    startedAt: TimestampSchema.nullable(),
    completedAt: TimestampSchema.nullable(),
  })
  .strict();

export const ExportFormatSchema = z.enum(["pptx", "pdf", "html"]);
export const ExportStatusSchema = z.enum(["started", "completed", "failed"]);

export const ExportRecordSchema = z
  .object({
    id: EntityIdSchema,
    deckId: EntityIdSchema,
    deckRevision: z.number().int().positive(),
    actorId: EntityIdSchema,
    format: ExportFormatSchema,
    status: ExportStatusSchema,
    error: z.string().trim().min(1).max(10_000).nullable(),
    createdAt: TimestampSchema,
    completedAt: TimestampSchema.nullable(),
  })
  .strict();

export const AnalyticsEventSchema = z
  .object({
    id: EntityIdSchema,
    actorId: EntityIdSchema.nullable(),
    organizationId: EntityIdSchema.nullable(),
    name: z.string().trim().min(1).max(200),
    properties: z.record(z.string(), z.json()),
    occurredAt: TimestampSchema,
  })
  .strict();

export type User = z.infer<typeof UserSchema>;
export type Organization = z.infer<typeof OrganizationSchema>;
export type OrganizationMembership = z.infer<typeof OrganizationMembershipSchema>;
export type DeckVisibility = z.infer<typeof DeckVisibilitySchema>;
export type DeckCollaboratorRole = z.infer<typeof DeckCollaboratorRoleSchema>;
export type DeckMetadata = z.infer<typeof DeckMetadataSchema>;
export type DeckRevision = z.infer<typeof DeckRevisionSchema>;
export type DeckCollaborator = z.infer<typeof DeckCollaboratorSchema>;
export type Theme = z.infer<typeof ThemeSchema>;
export type Asset = z.infer<typeof AssetSchema>;
export type GenerationJob = z.infer<typeof GenerationJobSchema>;
export type ExportFormat = z.infer<typeof ExportFormatSchema>;
export type ExportStatus = z.infer<typeof ExportStatusSchema>;
export type ExportRecord = z.infer<typeof ExportRecordSchema>;
export type AnalyticsEvent = z.infer<typeof AnalyticsEventSchema>;

export type DeckWithDocument = {
  deck: DeckMetadata;
  revision: DeckRevision;
  document: DeckDocumentV1;
};
