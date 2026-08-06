import { z } from "zod";

import {
  AnalyticsEventSchema,
  AssetSchema,
  DeckCollaboratorSchema,
  DeckMetadataSchema,
  DeckRevisionSchema,
  ExportRecordSchema,
  GenerationJobSchema,
  OrganizationMembershipSchema,
  OrganizationSchema,
  ThemeSchema,
  UserSchema,
} from "@/domain/entities";

export const LOCAL_DATABASE_VERSION = 5 as const;

export const LocalDatabaseSchema = z
  .object({
    databaseVersion: z.literal(LOCAL_DATABASE_VERSION),
    users: z.array(UserSchema),
    organizations: z.array(OrganizationSchema),
    organizationMemberships: z.array(OrganizationMembershipSchema),
    decks: z.array(DeckMetadataSchema),
    deckRevisions: z.array(DeckRevisionSchema),
    deckCollaborators: z.array(DeckCollaboratorSchema),
    themes: z.array(ThemeSchema),
    assets: z.array(AssetSchema),
    generationJobs: z.array(GenerationJobSchema),
    exportRecords: z.array(ExportRecordSchema),
    analyticsEvents: z.array(AnalyticsEventSchema),
  })
  .strict()
  .superRefine((database, context) => {
    const passportIdentities = new Set<string>();
    for (const [index, user] of database.users.entries()) {
      const key = JSON.stringify([user.passportIssuer, user.passportSubject]);
      if (passportIdentities.has(key)) {
        context.addIssue({
          code: "custom",
          message: "Passport issuer and subject pairs must be unique",
          path: ["users", index, "passportSubject"],
        });
      }
      passportIdentities.add(key);
    }

    const deckIds = new Set(database.decks.map((deck) => deck.id));
    const userIds = new Set(database.users.map((user) => user.id));
    for (const [index, revision] of database.deckRevisions.entries()) {
      if (!deckIds.has(revision.deckId)) {
        context.addIssue({
          code: "custom",
          message: `Revision references missing deck: ${revision.deckId}`,
          path: ["deckRevisions", index, "deckId"],
        });
      }
    }

    for (const [index, deck] of database.decks.entries()) {
      const current = database.deckRevisions.find(
        (revision) => revision.deckId === deck.id && revision.revision === deck.currentRevision,
      );
      if (!current) {
        context.addIssue({
          code: "custom",
          message: `Deck is missing current revision ${deck.currentRevision}`,
          path: ["decks", index, "currentRevision"],
        });
      }
    }

    const collaboratorPairs = new Set<string>();
    for (const [index, collaborator] of database.deckCollaborators.entries()) {
      const key = JSON.stringify([collaborator.deckId, collaborator.userId]);
      if (collaboratorPairs.has(key)) {
        context.addIssue({
          code: "custom",
          message: "A user can have only one collaborator role per deck",
          path: ["deckCollaborators", index, "userId"],
        });
      }
      collaboratorPairs.add(key);

      if (!deckIds.has(collaborator.deckId)) {
        context.addIssue({
          code: "custom",
          message: `Collaborator references missing deck: ${collaborator.deckId}`,
          path: ["deckCollaborators", index, "deckId"],
        });
      }
      if (!userIds.has(collaborator.userId)) {
        context.addIssue({
          code: "custom",
          message: `Collaborator references missing user: ${collaborator.userId}`,
          path: ["deckCollaborators", index, "userId"],
        });
      }
    }

    const generationKeys = new Set<string>();
    for (const [index, job] of database.generationJobs.entries()) {
      const key = JSON.stringify([job.actorId, job.idempotencyKey]);
      if (generationKeys.has(key)) {
        context.addIssue({
          code: "custom",
          message: "Generation idempotency keys must be unique per actor",
          path: ["generationJobs", index, "idempotencyKey"],
        });
      }
      generationKeys.add(key);

      if (job.status === "succeeded" && (!job.deckId || !job.resultRevision)) {
        context.addIssue({
          code: "custom",
          message: "Succeeded generation jobs require a deck and result revision",
          path: ["generationJobs", index, "status"],
        });
      }
    }
  });

export type LocalDatabase = z.infer<typeof LocalDatabaseSchema>;
