import { migrateDeckDocument } from "@/domain/deck-document-migrations";

import { LOCAL_DATABASE_VERSION, type LocalDatabaseV1, LocalDatabaseV1Schema } from "./schema";

export class UnsupportedLocalDatabaseVersionError extends Error {
  readonly version: unknown;

  constructor(version: unknown) {
    super(`Unsupported local database version: ${String(version)}`);
    this.name = "UnsupportedLocalDatabaseVersionError";
    this.version = version;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function migrateRevisions(value: unknown): unknown[] {
  return arrayValue(value).map((revision) => {
    if (!isRecord(revision)) {
      return revision;
    }
    return {
      ...revision,
      document: migrateDeckDocument(revision.document),
    };
  });
}

export function migrateLocalDatabase(input: unknown): LocalDatabaseV1 {
  if (!isRecord(input)) {
    return LocalDatabaseV1Schema.parse(input);
  }

  const version = input.databaseVersion;
  if (version !== undefined && version !== 0 && version !== LOCAL_DATABASE_VERSION) {
    throw new UnsupportedLocalDatabaseVersionError(version);
  }

  const normalized = {
    databaseVersion: LOCAL_DATABASE_VERSION,
    users: arrayValue(input.users),
    organizations: arrayValue(input.organizations),
    organizationMemberships: arrayValue(input.organizationMemberships ?? input.memberships),
    decks: arrayValue(input.decks),
    deckRevisions: migrateRevisions(input.deckRevisions ?? input.revisions),
    themes: arrayValue(input.themes),
    assets: arrayValue(input.assets),
    generationJobs: arrayValue(input.generationJobs),
    exportRecords: arrayValue(input.exportRecords),
    analyticsEvents: arrayValue(input.analyticsEvents),
  };

  return LocalDatabaseV1Schema.parse(normalized);
}

export function parseLocalDatabase(input: unknown): LocalDatabaseV1 {
  return migrateLocalDatabase(input);
}
