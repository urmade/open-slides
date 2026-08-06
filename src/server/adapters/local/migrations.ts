import { migrateDeckDocument } from "@/domain/deck-document-migrations";

import { LOCAL_DATABASE_VERSION, type LocalDatabase, LocalDatabaseSchema } from "./schema";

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

function migrateUsers(value: unknown): unknown[] {
  return arrayValue(value).map((user) => {
    if (!isRecord(user)) {
      return user;
    }

    const id = typeof user.id === "string" ? user.id : "unknown";
    return {
      ...user,
      passportIssuer: user.passportIssuer ?? "https://grok-slides.local/migrated",
      passportSubject: user.passportSubject ?? id,
    };
  });
}

function migrateExportRecords(value: unknown): unknown[] {
  return arrayValue(value).map((record) => {
    if (!isRecord(record)) {
      return record;
    }
    const { storageKey: _storageKey, ...rest } = record;
    const status =
      record.status === "succeeded"
        ? "completed"
        : record.status === "queued" || record.status === "running"
          ? "started"
          : record.status;
    return {
      ...rest,
      status,
      completedAt: status === "started" ? null : record.completedAt,
    };
  });
}

export function migrateLocalDatabase(input: unknown): LocalDatabase {
  if (!isRecord(input)) {
    return LocalDatabaseSchema.parse(input);
  }

  const version = input.databaseVersion;
  if (
    version !== undefined &&
    version !== 0 &&
    version !== 1 &&
    version !== 2 &&
    version !== LOCAL_DATABASE_VERSION
  ) {
    throw new UnsupportedLocalDatabaseVersionError(version);
  }

  const normalized = {
    databaseVersion: LOCAL_DATABASE_VERSION,
    users: migrateUsers(input.users),
    organizations: arrayValue(input.organizations),
    organizationMemberships: arrayValue(input.organizationMemberships ?? input.memberships),
    decks: arrayValue(input.decks),
    deckRevisions: migrateRevisions(input.deckRevisions ?? input.revisions),
    deckCollaborators: arrayValue(input.deckCollaborators ?? input.collaborators),
    themes: arrayValue(input.themes),
    assets: arrayValue(input.assets),
    generationJobs: arrayValue(input.generationJobs),
    exportRecords: migrateExportRecords(input.exportRecords),
    analyticsEvents: arrayValue(input.analyticsEvents),
  };

  return LocalDatabaseSchema.parse(normalized);
}

export function parseLocalDatabase(input: unknown): LocalDatabase {
  return migrateLocalDatabase(input);
}
