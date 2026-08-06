import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { DeckDocumentV1 } from "@/domain/deck-document";
import {
  migrateDeckDocument,
  UnsupportedDeckDocumentVersionError,
} from "@/domain/deck-document-migrations";
import type { AnalyticsEvent, Asset, ExportRecord, GenerationJob } from "@/domain/entities";
import {
  DuplicateEntityError,
  EntityNotFoundError,
  LastOwnerError,
  PermissionDeniedError,
  RevisionConflictError,
} from "@/server/ports/errors";
import { DeckPermissionService } from "@/server/services/deck-permission-service";
import { type DeckEntityKind, DeckService } from "@/server/services/deck-service";

import { LocalJsonDatabaseAdapter } from "./local-json-database";
import { parseLocalDatabase } from "./migrations";
import { createSeedDatabase } from "./seeds";

const actor = {
  userId: "user-test",
  organizationId: "org-test",
};

const testDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    testDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

async function createTestDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), "grok-slides-"));
  testDirectories.push(directory);
  return directory;
}

function createIdFactory(): (kind: DeckEntityKind) => string {
  let nextId = 0;
  return (kind) => {
    nextId += 1;
    return `${kind}-test-${nextId}`;
  };
}

function createClock(): () => Date {
  let timestamp = Date.parse("2026-02-01T00:00:00.000Z");
  return () => {
    timestamp += 1_000;
    return new Date(timestamp);
  };
}

function createDocument(title = "A structured deck"): DeckDocumentV1 {
  return {
    schemaVersion: 1,
    pages: [
      {
        id: "page-cover",
        template: "cover",
        title,
        subtitle: "Every supported template",
        notes: "Opening notes",
      },
      {
        id: "page-section",
        template: "section",
        label: "01",
        title: "Section",
        notes: "",
      },
      {
        id: "page-bullets",
        template: "bullets",
        title: "Bullets",
        items: [{ text: "First point", detail: "Supporting detail" }],
        notes: "Bullet notes",
      },
      {
        id: "page-columns",
        template: "two-column",
        title: "Two columns",
        left: { heading: "Left", body: "Left body" },
        right: { heading: "Right", items: [{ text: "Right point" }] },
        notes: "",
      },
      {
        id: "page-cards",
        template: "cards",
        title: "Cards",
        cards: [{ label: "A", title: "Card", body: "Card body" }],
        notes: "",
      },
      {
        id: "page-quote",
        template: "quote",
        quote: "Clarity is a feature.",
        attribution: "Grok Slides",
        notes: "Pause here",
      },
      {
        id: "page-image",
        template: "image-focus",
        title: "Image",
        assetId: "asset-example",
        alt: "An illustrative placeholder",
        fit: "cover",
        notes: "",
      },
      {
        id: "page-closing",
        template: "closing",
        title: "Thank you",
        callToAction: {
          label: "Learn more",
          url: "https://example.test",
        },
        notes: "Closing notes",
      },
    ],
  };
}

async function createHarness() {
  const dataDir = await createTestDirectory();
  const adapter = new LocalJsonDatabaseAdapter({ dataDir, seed: false });
  const permissions = new DeckPermissionService({
    collaborators: adapter,
    organizations: adapter,
  });
  const analytics = { record: vi.fn().mockResolvedValue({}) };
  const service = new DeckService({ collaborators: adapter, decks: adapter }, permissions, {
    analytics,
    clock: createClock(),
    idFactory: createIdFactory(),
  });
  return { adapter, analytics, dataDir, service };
}

describe("LocalJsonDatabaseAdapter deck contract", () => {
  it("creates deterministic seed data for local development", async () => {
    const dataDir = await createTestDirectory();
    const adapter = new LocalJsonDatabaseAdapter({ dataDir });

    await expect(adapter.listOrganizationsForUser("user-ada")).resolves.toMatchObject([
      { id: "org-analytical-engine" },
    ]);
    await expect(adapter.listUsersByOrganization("org-analytical-engine")).resolves.toHaveLength(2);
    const themes = await adapter.listThemes();
    expect(themes).toHaveLength(5);
    expect(themes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "theme-cursor-brand",
          isDefault: true,
          tokens: {
            palette: {
              bg: "#F7F7F4",
              text: "#26251E",
              accent: "#F54E00",
            },
            fonts: expect.any(Object),
            radius: 4,
            typeScale: expect.any(Object),
          },
        }),
        expect.objectContaining({ id: "theme-replit" }),
        expect.objectContaining({ id: "theme-aurora" }),
        expect.objectContaining({ id: "theme-bright-sans" }),
      ]),
    );
    const assets = await adapter.listAssets({ organizationId: null });
    expect(assets).toHaveLength(4);
    expect(assets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "asset-cursor-title-slide",
          ownerId: null,
          storageKey: "/assets/library/title_slide.svg",
          attributionNotes: expect.stringContaining("Cursor brand artwork"),
        }),
      ]),
    );
    await expect(adapter.getDeckById("deck-sample")).resolves.toMatchObject({
      currentRevision: 1,
      title: "The Analytical Engine",
    });
    await expect(adapter.listDeckCollaborators("deck-sample")).resolves.toMatchObject([
      { role: "owner", userId: "user-ada" },
      { role: "editor", userId: "user-grace" },
    ]);
  });

  it("lists only accessible decks and enforces collaborator capabilities", async () => {
    const dataDir = await createTestDirectory();
    const adapter = new LocalJsonDatabaseAdapter({ dataDir });
    const permissions = new DeckPermissionService({
      collaborators: adapter,
      organizations: adapter,
    });
    const service = new DeckService({ collaborators: adapter, decks: adapter }, permissions, {
      clock: createClock(),
      idFactory: createIdFactory(),
    });
    const ada = { userId: "user-ada" };
    const grace = { userId: "user-grace" };
    const unknown = { userId: "user-unknown" };

    await expect(service.listDecks({ actor: unknown })).resolves.toEqual([]);
    await expect(service.listDecks({ actor: grace })).resolves.toMatchObject([
      { id: "deck-sample" },
    ]);

    const privateDeck = await service.createDeck({
      actor: ada,
      title: "Private collaboration",
      visibility: "private",
      document: createDocument(),
    });
    await expect(
      service.readDeck({ actor: grace, deckId: privateDeck.deck.id }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);

    await service.setCollaboratorRole({
      actor: ada,
      deckId: privateDeck.deck.id,
      userId: grace.userId,
      role: "viewer",
    });
    await expect(service.readDeck({ actor: grace, deckId: privateDeck.deck.id })).resolves.toEqual(
      privateDeck,
    );
    await expect(
      service.appendRevision({
        actor: grace,
        deckId: privateDeck.deck.id,
        expectedRevision: 1,
        document: createDocument("Viewer edit"),
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);

    await expect(
      service.removeCollaborator({
        actor: ada,
        deckId: "deck-sample",
        userId: ada.userId,
      }),
    ).rejects.toBeInstanceOf(LastOwnerError);
  });

  it("creates, lists, reads, updates, and appends immutable revisions", async () => {
    const { adapter, analytics, service } = await createHarness();
    const document = createDocument();
    const created = await service.createDeck({
      actor,
      title: "  Original title  ",
      description: "  Description  ",
      visibility: "private",
      themeId: "theme-test",
      document,
      message: "Initial revision",
    });

    expect(created.deck).toMatchObject({
      currentRevision: 1,
      description: "Description",
      ownerId: actor.userId,
      title: "Original title",
      visibility: "private",
    });
    await expect(service.listDecks({ actor })).resolves.toEqual([created.deck]);
    await expect(service.readDeck({ actor, deckId: created.deck.id })).resolves.toEqual(created);
    expect(analytics.record).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-test",
        name: "deck.created",
      }),
    );
    expect(analytics.record).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-test",
        name: "theme.applied",
      }),
    );

    const updatedDocument = createDocument("A revised deck");
    const updated = await service.updateDeck({
      actor,
      deckId: created.deck.id,
      expectedRevision: 1,
      document: updatedDocument,
      message: "Clarify the opening",
      metadata: {
        title: "Revised title",
        visibility: "organization",
        organizationId: actor.organizationId,
      },
    });

    expect(updated.deck).toMatchObject({
      currentRevision: 2,
      organizationId: actor.organizationId,
      title: "Revised title",
      visibility: "organization",
    });
    expect(updated.revision.document.pages.map((page) => page.id)).toEqual(
      document.pages.map((page) => page.id),
    );
    const revisions = await adapter.listDeckRevisions(created.deck.id);
    expect(
      revisions.map((revision) => {
        const firstPage = revision.document.pages[0];
        return {
          revision: revision.revision,
          title: firstPage?.template === "cover" ? firstPage.title : undefined,
        };
      }),
    ).toEqual([
      { revision: 1, title: "A structured deck" },
      { revision: 2, title: "A revised deck" },
    ]);
    const initial = await service.readDeck({
      actor,
      deckId: created.deck.id,
      revision: 1,
    });
    expect(initial.revision.revision).toBe(1);
    expect(initial.revision.document.pages[0]).toMatchObject({
      notes: "Opening notes",
    });
  });

  it("persists data across adapter restarts", async () => {
    const { dataDir, service } = await createHarness();
    const created = await service.createDeck({
      actor,
      title: "Persistent deck",
      visibility: "private",
      document: createDocument(),
    });
    await service.appendRevision({
      actor,
      deckId: created.deck.id,
      expectedRevision: 1,
      document: createDocument("Persisted revision"),
    });

    const restartedAdapter = new LocalJsonDatabaseAdapter({ dataDir, seed: false });
    const restartedPermissions = new DeckPermissionService({
      collaborators: restartedAdapter,
      organizations: restartedAdapter,
    });
    const restartedService = new DeckService(
      { collaborators: restartedAdapter, decks: restartedAdapter },
      restartedPermissions,
    );
    const persisted = await restartedService.readDeck({
      actor,
      deckId: created.deck.id,
    });
    expect(persisted.deck).toMatchObject({
      currentRevision: 2,
      title: "Persistent deck",
    });
    expect(persisted.revision.revision).toBe(2);
    expect(persisted.revision.document.pages[0]).toMatchObject({
      title: "Persisted revision",
    });
  });

  it("duplicates content into a new deck with new stable page ids", async () => {
    const { service } = await createHarness();
    const created = await service.createDeck({
      actor,
      title: "Source",
      visibility: "private",
      document: createDocument(),
    });
    const duplicate = await service.duplicateDeck({
      actor,
      deckId: created.deck.id,
    });

    expect(duplicate.deck).toMatchObject({
      currentRevision: 1,
      title: "Source (Copy)",
    });
    expect(duplicate.deck.id).not.toBe(created.deck.id);
    expect(duplicate.revision.document.pages.map((page) => page.id)).not.toEqual(
      created.revision.document.pages.map((page) => page.id),
    );
    expect(duplicate.revision.document.pages.map(({ id: _id, ...page }) => page)).toEqual(
      created.revision.document.pages.map(({ id: _id, ...page }) => page),
    );
  });

  it("soft-deletes decks while retaining their append-only revision history", async () => {
    const { adapter, service } = await createHarness();
    const created = await service.createDeck({
      actor,
      title: "Delete me",
      visibility: "private",
      document: createDocument(),
    });

    const deleted = await service.deleteDeck({
      actor,
      deckId: created.deck.id,
      expectedRevision: 1,
    });

    expect(deleted.deletedAt).not.toBeNull();
    await expect(service.listDecks({ actor })).resolves.toEqual([]);
    await expect(service.readDeck({ actor, deckId: created.deck.id })).rejects.toBeInstanceOf(
      EntityNotFoundError,
    );
    await expect(adapter.getDeckById(created.deck.id, { includeDeleted: true })).resolves.toEqual(
      deleted,
    );
    await expect(adapter.listDeckRevisions(created.deck.id)).resolves.toHaveLength(1);
  });

  it("serializes concurrent writes and rejects stale expected revisions", async () => {
    const { adapter, service } = await createHarness();
    const created = await service.createDeck({
      actor,
      title: "Concurrent deck",
      visibility: "private",
      document: createDocument(),
    });

    const results = await Promise.allSettled([
      service.appendRevision({
        actor,
        deckId: created.deck.id,
        expectedRevision: 1,
        document: createDocument("Writer one"),
      }),
      service.appendRevision({
        actor,
        deckId: created.deck.id,
        expectedRevision: 1,
        document: createDocument("Writer two"),
      }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected).toMatchObject({
      reason: expect.any(RevisionConflictError),
      status: "rejected",
    });
    expect((rejected as PromiseRejectedResult).reason).toMatchObject({
      actualRevision: 2,
      expectedRevision: 1,
    });
    await expect(adapter.listDeckRevisions(created.deck.id)).resolves.toHaveLength(2);
  });
});

describe("migration and parser utilities", () => {
  it("migrates unversioned slide documents with deterministic ids and notes", () => {
    const migrated = migrateDeckDocument({
      slides: [
        {
          id: "intro",
          type: "cover",
          title: "Legacy cover",
          speakerNotes: "Legacy notes",
        },
        {
          id: "intro",
          type: "bullets",
          title: "Legacy bullets",
          items: ["One", { text: "Two", description: "Detail" }],
        },
      ],
    });

    expect(migrated).toEqual({
      schemaVersion: 1,
      pages: [
        {
          id: "intro",
          template: "cover",
          title: "Legacy cover",
          notes: "Legacy notes",
        },
        {
          id: "intro-2",
          template: "bullets",
          title: "Legacy bullets",
          items: [{ text: "One" }, { text: "Two", detail: "Detail" }],
          notes: "",
        },
      ],
    });
  });

  it("migrates legacy database collection names and rejects future versions", () => {
    const seeded = createSeedDatabase();
    const { databaseVersion: _version, organizationMemberships, deckRevisions, ...rest } = seeded;
    const migrated = parseLocalDatabase({
      ...rest,
      memberships: organizationMemberships,
      revisions: deckRevisions,
    });

    expect(migrated.databaseVersion).toBe(5);
    expect(migrated.organizationMemberships).toHaveLength(2);
    expect(migrated.deckRevisions).toHaveLength(1);
    expect(migrated.deckCollaborators).toEqual(seeded.deckCollaborators);
    expect(() => migrateDeckDocument({ schemaVersion: 2, pages: [] })).toThrow(
      UnsupportedDeckDocumentVersionError,
    );
  });

  it("migrates version-one users and initializes collaborator storage", () => {
    const seeded = createSeedDatabase();
    const legacyUsers = seeded.users.map(
      ({ passportIssuer: _issuer, passportSubject: _subject, ...user }) => user,
    );
    const {
      deckCollaborators: _collaborators,
      databaseVersion: _version,
      ...legacyDatabase
    } = seeded;

    const migrated = parseLocalDatabase({
      ...legacyDatabase,
      databaseVersion: 1,
      users: legacyUsers,
    });

    expect(migrated.databaseVersion).toBe(5);
    expect(migrated.deckCollaborators).toEqual([]);
    expect(migrated.users).toMatchObject([
      {
        id: "user-ada",
        passportIssuer: "https://grok-slides.local/migrated",
        passportSubject: "user-ada",
      },
      {
        id: "user-grace",
        passportIssuer: "https://grok-slides.local/migrated",
        passportSubject: "user-grace",
      },
    ]);
  });

  it("migrates version-two export records without output storage pointers", () => {
    const seeded = createSeedDatabase();
    const migrated = parseLocalDatabase({
      ...seeded,
      databaseVersion: 2,
      exportRecords: [
        {
          id: "export-legacy",
          deckId: "deck-sample",
          deckRevision: 1,
          actorId: "user-ada",
          format: "pdf",
          status: "succeeded",
          storageKey: "exports/legacy.pdf",
          error: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          completedAt: "2026-01-01T00:00:01.000Z",
        },
      ],
    });

    expect(migrated.exportRecords).toEqual([
      {
        id: "export-legacy",
        deckId: "deck-sample",
        deckRevision: 1,
        actorId: "user-ada",
        format: "pdf",
        status: "completed",
        error: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        completedAt: "2026-01-01T00:00:01.000Z",
      },
    ]);
  });

  it("migrates version-three assets and jobs while merging the global seed library", () => {
    const seeded = createSeedDatabase();
    const migrated = parseLocalDatabase({
      ...seeded,
      databaseVersion: 3,
      themes: seeded.themes.filter((theme) => theme.id === "theme-editorial"),
      assets: [
        {
          id: "asset-legacy",
          organizationId: null,
          ownerId: "user-ada",
          fileName: "legacy.svg",
          mediaType: "image/svg+xml",
          byteSize: 12,
          storageKey: "/assets/legacy.svg",
          altText: "Legacy",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      generationJobs: [
        {
          id: "job-legacy",
          actorId: "user-ada",
          organizationId: null,
          deckId: null,
          prompt: "A legacy generated deck",
          status: "queued",
          error: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          completedAt: null,
        },
      ],
    });

    expect(migrated.databaseVersion).toBe(5);
    expect(migrated.themes).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "theme-cursor-brand" })]),
    );
    expect(migrated.assets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "asset-legacy", attributionNotes: null }),
        expect.objectContaining({ id: "asset-cursor-title-slide", ownerId: null }),
      ]),
    );
    expect(migrated.generationJobs).toEqual([
      expect.objectContaining({
        id: "job-legacy",
        title: "A legacy generated deck",
        themeId: "theme-cursor-brand",
        pageCount: 6,
        idempotencyKey: "legacy-job-legacy",
      }),
    ]);
  });
});

describe("LocalJsonDatabaseAdapter secondary repository contracts", () => {
  it("enforces unique Passport identities and persists collaborator repository changes", async () => {
    const dataDir = await createTestDirectory();
    const adapter = new LocalJsonDatabaseAdapter({ dataDir });
    const ada = await adapter.getUserById("user-ada");
    if (!ada) {
      throw new Error("Expected seeded Ada user");
    }

    await expect(
      adapter.createUser({
        ...ada,
        id: "user-duplicate-identity",
        email: "duplicate@example.test",
      }),
    ).rejects.toBeInstanceOf(DuplicateEntityError);

    const grace = await adapter.getDeckCollaborator("deck-sample", "user-grace");
    if (!grace) {
      throw new Error("Expected seeded Grace collaborator");
    }
    await adapter.upsertDeckCollaborator({
      ...grace,
      role: "viewer",
      updatedAt: "2026-03-01T00:00:00.000Z",
    });
    await expect(adapter.countDeckCollaboratorsByRole("deck-sample", "viewer")).resolves.toBe(1);

    const restarted = new LocalJsonDatabaseAdapter({ dataDir });
    await expect(restarted.getDeckCollaborator("deck-sample", "user-grace")).resolves.toMatchObject(
      { role: "viewer" },
    );
    await expect(restarted.deleteDeckCollaborator("deck-sample", "user-grace")).resolves.toBe(true);
    await expect(restarted.getDeckCollaborator("deck-sample", "user-grace")).resolves.toBeNull();
  });

  it("persists assets, jobs, exports, and analytics events", async () => {
    const dataDir = await createTestDirectory();
    const adapter = new LocalJsonDatabaseAdapter({ dataDir, seed: false });
    const createdAt = "2026-03-01T00:00:00.000Z";
    const asset: Asset = {
      id: "asset-test",
      organizationId: actor.organizationId ?? null,
      ownerId: actor.userId,
      fileName: "diagram.png",
      mediaType: "image/png",
      byteSize: 42,
      storageKey: "assets/diagram.png",
      altText: "A diagram",
      attributionNotes: null,
      createdAt,
    };
    const job: GenerationJob = {
      id: "job-test",
      actorId: actor.userId,
      organizationId: actor.organizationId ?? null,
      title: "Concise deck",
      deckId: null,
      resultRevision: null,
      prompt: "Create a concise deck",
      themeId: "theme-cursor-brand",
      coverAssetId: null,
      pageCount: 6,
      visibility: "private",
      idempotencyKey: "test-key-123",
      status: "queued",
      error: null,
      createdAt,
      updatedAt: createdAt,
      startedAt: null,
      completedAt: null,
    };
    const exportRecord: ExportRecord = {
      id: "export-test",
      deckId: "deck-test",
      deckRevision: 1,
      actorId: actor.userId,
      format: "pptx",
      status: "started",
      error: null,
      createdAt,
      completedAt: null,
    };
    const event: AnalyticsEvent = {
      id: "event-test",
      actorId: actor.userId,
      organizationId: actor.organizationId ?? null,
      name: "deck.created",
      properties: { deckId: "deck-test", source: "blank", slideCount: 2 },
      occurredAt: createdAt,
    };

    await adapter.createAsset(asset);
    await adapter.createGenerationJob(job);
    await adapter.updateGenerationJob(job.id, {
      status: "running",
      updatedAt: "2026-03-01T00:00:01.000Z",
    });
    await adapter.createExportRecord(exportRecord);
    const completedExport = await adapter.updateExportRecord(exportRecord.id, {
      status: "completed",
      error: null,
      completedAt: "2026-03-01T00:00:02.000Z",
    });
    await adapter.appendAnalyticsEvent(event);

    const restarted = new LocalJsonDatabaseAdapter({ dataDir, seed: false });
    await expect(restarted.getAssetById(asset.id)).resolves.toEqual(asset);
    await expect(restarted.getGenerationJobById(job.id)).resolves.toMatchObject({
      status: "running",
    });
    await expect(restarted.listExportRecordsForDeck("deck-test")).resolves.toEqual([
      completedExport,
    ]);
    await expect(restarted.listAnalyticsEvents({ name: "deck.created" })).resolves.toEqual([event]);
    await expect(restarted.deleteAsset(asset.id)).resolves.toBe(true);
    await expect(restarted.getAssetById(asset.id)).resolves.toBeNull();
  });
});
