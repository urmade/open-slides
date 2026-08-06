import type { FileHandle } from "node:fs/promises";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import type {
  AnalyticsEvent,
  AnalyticsEventName,
  Asset,
  DeckCollaborator,
  DeckCollaboratorRole,
  DeckMetadata,
  DeckRevision,
  ExportRecord,
  GenerationJob,
  Organization,
  OrganizationMembership,
  Theme,
  User,
} from "@/domain/entities";
import {
  AnalyticsEventSchema,
  AssetSchema,
  DeckCollaboratorSchema,
  DeckMetadataSchema,
  DeckRevisionSchema,
  ExportRecordSchema,
  GenerationJobSchema,
  UserSchema,
} from "@/domain/entities";
import type { AnalyticsEventRepository } from "@/server/ports/analytics-events";
import type { AssetRepository } from "@/server/ports/assets";
import type { DeckCollaboratorRepository } from "@/server/ports/deck-collaborators";
import type {
  DeckListFilter,
  DeckMetadataPatch,
  DeckRepository,
  DeckWriteResult,
} from "@/server/ports/decks";
import {
  DuplicateEntityError,
  EntityNotFoundError,
  RevisionConflictError,
} from "@/server/ports/errors";
import type { ExportRecordPatch, ExportRecordRepository } from "@/server/ports/export-records";
import type { GenerationJobPatch, GenerationJobRepository } from "@/server/ports/generation-jobs";
import type { OrganizationRepository } from "@/server/ports/organizations";
import type { ThemeRepository } from "@/server/ports/themes";
import type { UserRepository } from "@/server/ports/users";

import { parseLocalDatabase } from "./migrations";
import { LOCAL_DATABASE_VERSION, type LocalDatabase, LocalDatabaseSchema } from "./schema";
import { createSeedDatabase } from "./seeds";

const writeQueues = new Map<string, Promise<void>>();
let temporaryFileCounter = 0;

function enqueueWrite<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(operation);
  const tail = result.then(
    () => undefined,
    () => undefined,
  );
  writeQueues.set(key, tail);
  void tail.finally(() => {
    if (writeQueues.get(key) === tail) {
      writeQueues.delete(key);
    }
  });
  return result;
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

function emptyDatabase(): LocalDatabase {
  return {
    databaseVersion: LOCAL_DATABASE_VERSION,
    users: [],
    organizations: [],
    organizationMemberships: [],
    decks: [],
    deckRevisions: [],
    deckCollaborators: [],
    themes: [],
    assets: [],
    generationJobs: [],
    exportRecords: [],
    analyticsEvents: [],
  };
}

function compareByUpdatedAt(
  left: { id: string; updatedAt: string },
  right: { id: string; updatedAt: string },
): number {
  return right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id);
}

function compareByCreatedAt(
  left: { id: string; createdAt: string },
  right: { id: string; createdAt: string },
): number {
  return left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id);
}

function assertPassportIdentityAvailable(
  database: LocalDatabase,
  issuer: string,
  subject: string,
  exceptUserId?: string,
): void {
  const existing = database.users.find(
    (user) =>
      user.passportIssuer === issuer &&
      user.passportSubject === subject &&
      user.id !== exceptUserId,
  );
  if (existing) {
    throw new DuplicateEntityError("PassportIdentity", `${issuer}:${subject}`);
  }
}

export type LocalJsonDatabaseOptions = {
  dataDir?: string;
  fileName?: string;
  seed?: boolean;
};

export class LocalJsonDatabaseAdapter
  implements
    UserRepository,
    OrganizationRepository,
    DeckRepository,
    DeckCollaboratorRepository,
    ThemeRepository,
    AssetRepository,
    GenerationJobRepository,
    ExportRecordRepository,
    AnalyticsEventRepository
{
  readonly dataDir: string;
  readonly filePath: string;
  private readonly seed: boolean;
  private readonly ready: Promise<void>;

  constructor(options: LocalJsonDatabaseOptions = {}) {
    const configuredDataDir =
      options.dataDir ?? process.env.GROK_SLIDES_DATA_DIR ?? path.join(process.cwd(), ".data");
    this.dataDir = path.resolve(/* turbopackIgnore: true */ configuredDataDir);
    this.filePath = path.join(
      /* turbopackIgnore: true */ this.dataDir,
      options.fileName ?? "database.json",
    );
    this.seed = options.seed ?? true;
    this.ready = enqueueWrite(this.filePath, () => this.initialize());
  }

  private async initialize(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true });

    try {
      const database = await this.readDatabaseFile();
      await this.atomicWrite(database);
    } catch (error) {
      if (!isNodeError(error) || error.code !== "ENOENT") {
        throw error;
      }
      await this.atomicWrite(this.seed ? createSeedDatabase() : emptyDatabase());
    }
  }

  private async readDatabaseFile(): Promise<LocalDatabase> {
    const contents = await readFile(this.filePath, "utf8");
    return parseLocalDatabase(JSON.parse(contents) as unknown);
  }

  private async atomicWrite(database: LocalDatabase): Promise<void> {
    const parsed = LocalDatabaseSchema.parse(database);
    temporaryFileCounter += 1;
    const temporaryPath = `${this.filePath}.${process.pid}.${temporaryFileCounter}.tmp`;
    const handle = await open(temporaryPath, "w", 0o600);

    try {
      await handle.writeFile(`${JSON.stringify(parsed, null, 2)}\n`, "utf8");
      await handle.sync();
      await handle.close();
      await rename(temporaryPath, this.filePath);
      await this.syncDataDirectory();
    } catch (error) {
      await handle.close().catch(() => undefined);
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  private async syncDataDirectory(): Promise<void> {
    let handle: FileHandle | undefined;
    try {
      handle = await open(this.dataDir, "r");
      await handle.sync();
    } catch (error) {
      if (!isNodeError(error) || !["EINVAL", "ENOTSUP", "EISDIR"].includes(error.code ?? "")) {
        throw error;
      }
    } finally {
      await handle?.close();
    }
  }

  private async read<T>(reader: (database: LocalDatabase) => T): Promise<T> {
    await this.ready;
    await (writeQueues.get(this.filePath) ?? Promise.resolve());
    return reader(await this.readDatabaseFile());
  }

  private async mutate<T>(mutation: (database: LocalDatabase) => T | Promise<T>): Promise<T> {
    await this.ready;
    return enqueueWrite(this.filePath, async () => {
      const database = await this.readDatabaseFile();
      const result = await mutation(database);
      await this.atomicWrite(database);
      return result;
    });
  }

  async getUserById(id: string): Promise<User | null> {
    return this.read((database) => database.users.find((user) => user.id === id) ?? null);
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.read(
      (database) =>
        database.users.find((user) => user.email.toLowerCase() === normalizedEmail) ?? null,
    );
  }

  async getUserByPassportIdentity(issuer: string, subject: string): Promise<User | null> {
    const normalizedIssuer = issuer.trim();
    const normalizedSubject = subject.trim();
    return this.read(
      (database) =>
        database.users.find(
          (user) =>
            user.passportIssuer === normalizedIssuer && user.passportSubject === normalizedSubject,
        ) ?? null,
    );
  }

  async listUsersByOrganization(organizationId: string): Promise<User[]> {
    return this.read((database) => {
      const userIds = new Set(
        database.organizationMemberships
          .filter((membership) => membership.organizationId === organizationId)
          .map((membership) => membership.userId),
      );
      return database.users
        .filter((user) => userIds.has(user.id))
        .toSorted((left, right) => left.name.localeCompare(right.name));
    });
  }

  async createUser(input: User): Promise<User> {
    const user = UserSchema.parse(input);
    return this.mutate((database) => {
      if (database.users.some((candidate) => candidate.id === user.id)) {
        throw new DuplicateEntityError("User", user.id);
      }
      assertPassportIdentityAvailable(database, user.passportIssuer, user.passportSubject);
      database.users.push(user);
      return user;
    });
  }

  async syncUserFromPassport(input: {
    id: string;
    passportIssuer: string;
    passportSubject: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    updatedAt: string;
  }): Promise<User> {
    return this.mutate((database) => {
      const index = database.users.findIndex((user) => user.id === input.id);
      const user = database.users[index];
      if (!user) {
        throw new EntityNotFoundError("User", input.id);
      }
      assertPassportIdentityAvailable(
        database,
        input.passportIssuer,
        input.passportSubject,
        input.id,
      );
      const synced = UserSchema.parse({
        ...user,
        email: input.email,
        name: input.name,
        avatarUrl: input.avatarUrl,
        passportIssuer: input.passportIssuer,
        passportSubject: input.passportSubject,
        updatedAt: input.updatedAt,
      });
      database.users[index] = synced;
      return synced;
    });
  }

  async getOrganizationById(id: string): Promise<Organization | null> {
    return this.read(
      (database) => database.organizations.find((organization) => organization.id === id) ?? null,
    );
  }

  async listOrganizationsForUser(userId: string): Promise<Organization[]> {
    return this.read((database) => {
      const organizationIds = new Set(
        database.organizationMemberships
          .filter((membership) => membership.userId === userId)
          .map((membership) => membership.organizationId),
      );
      return database.organizations
        .filter((organization) => organizationIds.has(organization.id))
        .toSorted((left, right) => left.name.localeCompare(right.name));
    });
  }

  async getOrganizationMembership(
    organizationId: string,
    userId: string,
  ): Promise<OrganizationMembership | null> {
    return this.read(
      (database) =>
        database.organizationMemberships.find(
          (membership) =>
            membership.organizationId === organizationId && membership.userId === userId,
        ) ?? null,
    );
  }

  async listOrganizationMemberships(organizationId: string): Promise<OrganizationMembership[]> {
    return this.read((database) =>
      database.organizationMemberships.filter(
        (membership) => membership.organizationId === organizationId,
      ),
    );
  }

  async createDeck(deckInput: DeckMetadata, revisionInput: DeckRevision): Promise<DeckWriteResult> {
    const deck = DeckMetadataSchema.parse(deckInput);
    const revision = DeckRevisionSchema.parse(revisionInput);

    if (deck.currentRevision !== 1 || revision.revision !== 1 || revision.deckId !== deck.id) {
      throw new Error("A new deck must have a matching initial revision numbered 1");
    }

    return this.mutate((database) => {
      if (database.decks.some((candidate) => candidate.id === deck.id)) {
        throw new DuplicateEntityError("Deck", deck.id);
      }
      if (database.deckRevisions.some((candidate) => candidate.id === revision.id)) {
        throw new DuplicateEntityError("DeckRevision", revision.id);
      }

      database.decks.push(deck);
      database.deckRevisions.push(revision);
      return { deck, revision };
    });
  }

  async listDecks(filter: DeckListFilter = {}): Promise<DeckMetadata[]> {
    return this.read((database) =>
      database.decks
        .filter((deck) => filter.includeDeleted || deck.deletedAt === null)
        .filter((deck) => filter.ownerId === undefined || deck.ownerId === filter.ownerId)
        .filter(
          (deck) =>
            filter.organizationId === undefined || deck.organizationId === filter.organizationId,
        )
        .toSorted(compareByUpdatedAt),
    );
  }

  async getDeckById(
    id: string,
    options: { includeDeleted?: boolean } = {},
  ): Promise<DeckMetadata | null> {
    return this.read(
      (database) =>
        database.decks.find(
          (deck) => deck.id === id && (options.includeDeleted === true || deck.deletedAt === null),
        ) ?? null,
    );
  }

  async getDeckRevision(deckId: string, revision?: number): Promise<DeckRevision | null> {
    return this.read((database) => {
      const deck = database.decks.find((candidate) => candidate.id === deckId);
      if (!deck) {
        return null;
      }
      const targetRevision = revision ?? deck.currentRevision;
      return (
        database.deckRevisions.find(
          (candidate) => candidate.deckId === deckId && candidate.revision === targetRevision,
        ) ?? null
      );
    });
  }

  async listDeckRevisions(deckId: string): Promise<DeckRevision[]> {
    return this.read((database) =>
      database.deckRevisions
        .filter((revision) => revision.deckId === deckId)
        .toSorted((left, right) => left.revision - right.revision),
    );
  }

  async getDeckCollaborator(deckId: string, userId: string): Promise<DeckCollaborator | null> {
    return this.read(
      (database) =>
        database.deckCollaborators.find(
          (collaborator) => collaborator.deckId === deckId && collaborator.userId === userId,
        ) ?? null,
    );
  }

  async listDeckCollaborators(deckId: string): Promise<DeckCollaborator[]> {
    return this.read((database) =>
      database.deckCollaborators
        .filter((collaborator) => collaborator.deckId === deckId)
        .toSorted(
          (left, right) =>
            left.createdAt.localeCompare(right.createdAt) ||
            left.userId.localeCompare(right.userId),
        ),
    );
  }

  async countDeckCollaboratorsByRole(deckId: string, role: DeckCollaboratorRole): Promise<number> {
    return this.read(
      (database) =>
        database.deckCollaborators.filter(
          (collaborator) => collaborator.deckId === deckId && collaborator.role === role,
        ).length,
    );
  }

  async upsertDeckCollaborator(input: DeckCollaborator): Promise<DeckCollaborator> {
    const collaborator = DeckCollaboratorSchema.parse(input);
    return this.mutate((database) => {
      if (!database.decks.some((deck) => deck.id === collaborator.deckId)) {
        throw new EntityNotFoundError("Deck", collaborator.deckId);
      }
      if (!database.users.some((user) => user.id === collaborator.userId)) {
        throw new EntityNotFoundError("User", collaborator.userId);
      }

      const index = database.deckCollaborators.findIndex(
        (candidate) =>
          candidate.deckId === collaborator.deckId && candidate.userId === collaborator.userId,
      );
      if (index >= 0) {
        database.deckCollaborators[index] = collaborator;
      } else {
        database.deckCollaborators.push(collaborator);
      }
      return collaborator;
    });
  }

  async deleteDeckCollaborator(deckId: string, userId: string): Promise<boolean> {
    return this.mutate((database) => {
      const index = database.deckCollaborators.findIndex(
        (collaborator) => collaborator.deckId === deckId && collaborator.userId === userId,
      );
      if (index < 0) {
        return false;
      }
      database.deckCollaborators.splice(index, 1);
      return true;
    });
  }

  async appendDeckRevision(input: {
    deckId: string;
    expectedRevision: number;
    revision: DeckRevision;
    patch: DeckMetadataPatch;
  }): Promise<DeckWriteResult> {
    const revision = DeckRevisionSchema.parse(input.revision);

    return this.mutate((database) => {
      const deckIndex = database.decks.findIndex((deck) => deck.id === input.deckId);
      const deck = database.decks[deckIndex];
      if (!deck || deck.deletedAt !== null) {
        throw new EntityNotFoundError("Deck", input.deckId);
      }
      if (deck.currentRevision !== input.expectedRevision) {
        throw new RevisionConflictError(input.deckId, input.expectedRevision, deck.currentRevision);
      }
      if (revision.deckId !== input.deckId || revision.revision !== input.expectedRevision + 1) {
        throw new Error("The appended revision must be the next revision for the deck");
      }
      if (
        database.deckRevisions.some(
          (candidate) =>
            candidate.id === revision.id ||
            (candidate.deckId === input.deckId && candidate.revision === revision.revision),
        )
      ) {
        throw new DuplicateEntityError("DeckRevision", revision.id);
      }

      const patchedDeck: DeckMetadata = {
        ...deck,
        currentRevision: revision.revision,
        updatedAt: input.patch.updatedAt,
        title: input.patch.title ?? deck.title,
        description:
          input.patch.description === undefined ? deck.description : input.patch.description,
        organizationId:
          input.patch.organizationId === undefined
            ? deck.organizationId
            : input.patch.organizationId,
        visibility: input.patch.visibility ?? deck.visibility,
        themeId: input.patch.themeId === undefined ? deck.themeId : input.patch.themeId,
      };
      const parsedDeck = DeckMetadataSchema.parse(patchedDeck);
      database.decks[deckIndex] = parsedDeck;
      database.deckRevisions.push(revision);
      return { deck: parsedDeck, revision };
    });
  }

  async updateDeckSharing(input: {
    deckId: string;
    visibility: DeckMetadata["visibility"];
    organizationId: string | null;
    updatedAt: string;
  }): Promise<DeckMetadata> {
    return this.mutate((database) => {
      const deckIndex = database.decks.findIndex((deck) => deck.id === input.deckId);
      const deck = database.decks[deckIndex];
      if (!deck || deck.deletedAt !== null) {
        throw new EntityNotFoundError("Deck", input.deckId);
      }
      const updated = DeckMetadataSchema.parse({
        ...deck,
        visibility: input.visibility,
        organizationId: input.organizationId,
        updatedAt: input.updatedAt,
      });
      database.decks[deckIndex] = updated;
      return updated;
    });
  }

  async softDeleteDeck(input: {
    deckId: string;
    expectedRevision: number;
    deletedAt: string;
  }): Promise<DeckMetadata> {
    return this.mutate((database) => {
      const deckIndex = database.decks.findIndex((deck) => deck.id === input.deckId);
      const deck = database.decks[deckIndex];
      if (!deck || deck.deletedAt !== null) {
        throw new EntityNotFoundError("Deck", input.deckId);
      }
      if (deck.currentRevision !== input.expectedRevision) {
        throw new RevisionConflictError(input.deckId, input.expectedRevision, deck.currentRevision);
      }

      const deletedDeck = DeckMetadataSchema.parse({
        ...deck,
        updatedAt: input.deletedAt,
        deletedAt: input.deletedAt,
      });
      database.decks[deckIndex] = deletedDeck;
      return deletedDeck;
    });
  }

  async getThemeById(id: string): Promise<Theme | null> {
    return this.read((database) => database.themes.find((theme) => theme.id === id) ?? null);
  }

  async listThemes(options: { organizationId?: string | null } = {}): Promise<Theme[]> {
    return this.read((database) =>
      database.themes
        .filter(
          (theme) =>
            options.organizationId === undefined ||
            (options.organizationId !== null && theme.organizationId === null) ||
            theme.organizationId === options.organizationId,
        )
        .toSorted((left, right) => left.name.localeCompare(right.name)),
    );
  }

  async createAsset(input: Asset): Promise<Asset> {
    const asset = AssetSchema.parse(input);
    return this.mutate((database) => {
      if (database.assets.some((candidate) => candidate.id === asset.id)) {
        throw new DuplicateEntityError("Asset", asset.id);
      }
      database.assets.push(asset);
      return asset;
    });
  }

  async getAssetById(id: string): Promise<Asset | null> {
    return this.read((database) => database.assets.find((asset) => asset.id === id) ?? null);
  }

  async listAssets(
    options: { ownerId?: string | null; organizationId?: string | null } = {},
  ): Promise<Asset[]> {
    return this.read((database) =>
      database.assets
        .filter((asset) => options.ownerId === undefined || asset.ownerId === options.ownerId)
        .filter(
          (asset) =>
            options.organizationId === undefined || asset.organizationId === options.organizationId,
        )
        .toSorted(compareByCreatedAt),
    );
  }

  async deleteAsset(id: string): Promise<boolean> {
    return this.mutate((database) => {
      const index = database.assets.findIndex((asset) => asset.id === id);
      if (index < 0) {
        return false;
      }
      database.assets.splice(index, 1);
      return true;
    });
  }

  async createGenerationJob(input: GenerationJob): Promise<GenerationJob> {
    const job = GenerationJobSchema.parse(input);
    return this.mutate((database) => {
      if (database.generationJobs.some((candidate) => candidate.id === job.id)) {
        throw new DuplicateEntityError("GenerationJob", job.id);
      }
      if (
        database.generationJobs.some(
          (candidate) =>
            candidate.actorId === job.actorId && candidate.idempotencyKey === job.idempotencyKey,
        )
      ) {
        throw new DuplicateEntityError(
          "GenerationIdempotencyKey",
          `${job.actorId}:${job.idempotencyKey}`,
        );
      }
      database.generationJobs.push(job);
      return job;
    });
  }

  async getGenerationJobById(id: string): Promise<GenerationJob | null> {
    return this.read((database) => database.generationJobs.find((job) => job.id === id) ?? null);
  }

  async getGenerationJobByIdempotencyKey(
    actorId: string,
    idempotencyKey: string,
  ): Promise<GenerationJob | null> {
    return this.read(
      (database) =>
        database.generationJobs.find(
          (job) => job.actorId === actorId && job.idempotencyKey === idempotencyKey,
        ) ?? null,
    );
  }

  async updateGenerationJob(id: string, patch: GenerationJobPatch): Promise<GenerationJob> {
    return this.mutate((database) => {
      const index = database.generationJobs.findIndex((job) => job.id === id);
      const job = database.generationJobs[index];
      if (!job) {
        throw new EntityNotFoundError("GenerationJob", id);
      }
      const updatedJob = GenerationJobSchema.parse({
        ...job,
        status: patch.status,
        updatedAt: patch.updatedAt,
        deckId: patch.deckId === undefined ? job.deckId : patch.deckId,
        resultRevision:
          patch.resultRevision === undefined ? job.resultRevision : patch.resultRevision,
        error: patch.error === undefined ? job.error : patch.error,
        startedAt: patch.startedAt === undefined ? job.startedAt : patch.startedAt,
        completedAt: patch.completedAt === undefined ? job.completedAt : patch.completedAt,
      });
      database.generationJobs[index] = updatedJob;
      return updatedJob;
    });
  }

  async createExportRecord(input: ExportRecord): Promise<ExportRecord> {
    const record = ExportRecordSchema.parse(input);
    return this.mutate((database) => {
      if (database.exportRecords.some((candidate) => candidate.id === record.id)) {
        throw new DuplicateEntityError("ExportRecord", record.id);
      }
      database.exportRecords.push(record);
      return record;
    });
  }

  async getExportRecordById(id: string): Promise<ExportRecord | null> {
    return this.read(
      (database) => database.exportRecords.find((record) => record.id === id) ?? null,
    );
  }

  async listExportRecordsForDeck(deckId: string): Promise<ExportRecord[]> {
    return this.read((database) =>
      database.exportRecords
        .filter((record) => record.deckId === deckId)
        .toSorted(compareByCreatedAt),
    );
  }

  async updateExportRecord(id: string, patch: ExportRecordPatch): Promise<ExportRecord> {
    return this.mutate((database) => {
      const index = database.exportRecords.findIndex((record) => record.id === id);
      const record = database.exportRecords[index];
      if (!record) {
        throw new EntityNotFoundError("ExportRecord", id);
      }
      const updated = ExportRecordSchema.parse({
        ...record,
        status: patch.status,
        error: patch.error,
        completedAt: patch.completedAt,
      });
      database.exportRecords[index] = updated;
      return updated;
    });
  }

  async appendAnalyticsEvent(input: AnalyticsEvent): Promise<AnalyticsEvent> {
    const event = AnalyticsEventSchema.parse(input);
    return this.mutate((database) => {
      if (database.analyticsEvents.some((candidate) => candidate.id === event.id)) {
        throw new DuplicateEntityError("AnalyticsEvent", event.id);
      }
      database.analyticsEvents.push(event);
      return event;
    });
  }

  async listAnalyticsEvents(
    options: { actorId?: string; organizationId?: string; name?: AnalyticsEventName } = {},
  ): Promise<AnalyticsEvent[]> {
    return this.read((database) =>
      database.analyticsEvents
        .filter((event) => options.actorId === undefined || event.actorId === options.actorId)
        .filter(
          (event) =>
            options.organizationId === undefined || event.organizationId === options.organizationId,
        )
        .filter((event) => options.name === undefined || event.name === options.name)
        .toSorted((left, right) => left.occurredAt.localeCompare(right.occurredAt)),
    );
  }
}
