import { z } from "zod";

import {
  AnalyticsEventSchema,
  AssetSchema,
  DeckMetadataSchema,
  DeckRevisionSchema,
  ExportRecordSchema,
  GenerationJobSchema,
  OrganizationMembershipSchema,
  OrganizationSchema,
  ThemeSchema,
  UserSchema,
} from "@/domain/entities";

export const LOCAL_DATABASE_VERSION = 1 as const;

export const LocalDatabaseV1Schema = z
  .object({
    databaseVersion: z.literal(LOCAL_DATABASE_VERSION),
    users: z.array(UserSchema),
    organizations: z.array(OrganizationSchema),
    organizationMemberships: z.array(OrganizationMembershipSchema),
    decks: z.array(DeckMetadataSchema),
    deckRevisions: z.array(DeckRevisionSchema),
    themes: z.array(ThemeSchema),
    assets: z.array(AssetSchema),
    generationJobs: z.array(GenerationJobSchema),
    exportRecords: z.array(ExportRecordSchema),
    analyticsEvents: z.array(AnalyticsEventSchema),
  })
  .strict()
  .superRefine((database, context) => {
    const deckIds = new Set(database.decks.map((deck) => deck.id));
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
  });

export type LocalDatabaseV1 = z.infer<typeof LocalDatabaseV1Schema>;
