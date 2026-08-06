import { migrateDeckDocument } from "@/domain/deck-document-migrations";
import { AnalyticsEventSchema } from "@/domain/entities";

import { SEEDED_ASSETS, SEEDED_THEMES } from "./library-seeds";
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

function migrateAssets(value: unknown): unknown[] {
  return arrayValue(value).map((asset) => {
    if (!isRecord(asset)) {
      return asset;
    }
    return {
      ...asset,
      ownerId: asset.ownerId ?? null,
      attributionNotes: asset.attributionNotes ?? null,
    };
  });
}

function migrateGenerationJobs(value: unknown): unknown[] {
  return arrayValue(value).map((job) => {
    if (!isRecord(job)) {
      return job;
    }

    const id = typeof job.id === "string" ? job.id : "unknown";
    const prompt =
      typeof job.prompt === "string" && job.prompt.trim() ? job.prompt.trim() : "Generated deck";
    const previousStatus = job.status;
    const canSucceed = previousStatus === "succeeded" && typeof job.deckId === "string";
    const status =
      previousStatus === "queued" || previousStatus === "running" || canSucceed
        ? previousStatus
        : "failed";
    const updatedAt =
      typeof job.updatedAt === "string"
        ? job.updatedAt
        : typeof job.createdAt === "string"
          ? job.createdAt
          : "2026-01-01T00:00:00.000Z";

    return {
      ...job,
      title:
        typeof job.title === "string" && job.title.trim()
          ? job.title
          : prompt.split(/[.!?\n]/)[0]?.slice(0, 500) || "Generated deck",
      themeId:
        typeof job.themeId === "string" && job.themeId.trim() ? job.themeId : "theme-cursor-brand",
      coverAssetId: typeof job.coverAssetId === "string" ? job.coverAssetId : null,
      pageCount:
        typeof job.pageCount === "number" && job.pageCount >= 3 && job.pageCount <= 12
          ? Math.trunc(job.pageCount)
          : 6,
      visibility: job.visibility === "organization" ? "organization" : "private",
      idempotencyKey:
        typeof job.idempotencyKey === "string" && job.idempotencyKey.length >= 8
          ? job.idempotencyKey
          : `legacy-${id}`,
      status,
      deckId: canSucceed ? job.deckId : (job.deckId ?? null),
      resultRevision: canSucceed
        ? typeof job.resultRevision === "number"
          ? job.resultRevision
          : 1
        : null,
      error:
        status === "failed"
          ? typeof job.error === "string" && job.error.trim()
            ? job.error
            : "Legacy generation did not complete"
          : null,
      updatedAt,
      startedAt: status === "queued" ? null : (job.startedAt ?? job.createdAt ?? updatedAt),
      completedAt:
        status === "succeeded" || status === "failed" ? (job.completedAt ?? updatedAt) : null,
    };
  });
}

function migrateAnalyticsEvents(value: unknown): unknown[] {
  return arrayValue(value).flatMap((event) => {
    const parsed = AnalyticsEventSchema.safeParse(event);
    return parsed.success ? [parsed.data] : [];
  });
}

function mergeSeedRecords(records: unknown[], seeds: Array<{ id: string }>): unknown[] {
  const ids = new Set(
    records.flatMap((record) =>
      isRecord(record) && typeof record.id === "string" ? [record.id] : [],
    ),
  );
  return [...records, ...seeds.filter((seed) => !ids.has(seed.id))];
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
    version !== 3 &&
    version !== 4 &&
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
    themes: mergeSeedRecords(arrayValue(input.themes), SEEDED_THEMES),
    assets: mergeSeedRecords(migrateAssets(input.assets), SEEDED_ASSETS),
    generationJobs: migrateGenerationJobs(input.generationJobs),
    exportRecords: migrateExportRecords(input.exportRecords),
    analyticsEvents: migrateAnalyticsEvents(input.analyticsEvents),
  };

  return LocalDatabaseSchema.parse(normalized);
}

export function parseLocalDatabase(input: unknown): LocalDatabase {
  return migrateLocalDatabase(input);
}
