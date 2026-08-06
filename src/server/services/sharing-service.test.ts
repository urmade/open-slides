import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { LocalJsonDatabaseAdapter } from "@/server/adapters/local/local-json-database";
import { LastOwnerError, PermissionDeniedError, UserMustSignInError } from "@/server/ports/errors";

import { AnalyticsService } from "./analytics-service";
import { DeckPermissionService } from "./deck-permission-service";
import { DeckService } from "./deck-service";
import { SharingService } from "./sharing-service";

const testDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    testDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

async function harness() {
  const dataDir = await mkdtemp(path.join(tmpdir(), "grok-slides-sharing-"));
  testDirectories.push(dataDir);
  const storage = new LocalJsonDatabaseAdapter({ dataDir });
  const permissions = new DeckPermissionService({
    collaborators: storage,
    organizations: storage,
  });
  const analytics = new AnalyticsService(
    { events: storage, organizations: storage },
    {
      clock: () => new Date("2026-08-06T12:00:00.000Z"),
      idFactory: (() => {
        let next = 0;
        return () => `event-sharing-${++next}`;
      })(),
    },
  );
  const service = new SharingService(
    {
      collaborators: storage,
      decks: storage,
      organizations: storage,
      users: storage,
    },
    permissions,
    analytics,
    { clock: () => new Date("2026-08-06T12:00:00.000Z") },
  );
  let nextEntityId = 0;
  const decks = new DeckService({ collaborators: storage, decks: storage }, permissions, {
    clock: () => new Date("2026-08-06T12:00:00.000Z"),
    idFactory: (kind) => `${kind}-owner-test-${++nextEntityId}`,
  });
  return { decks, permissions, service, storage };
}

describe("SharingService", () => {
  it("returns enriched sharing state and applies viewer/editor role changes immediately", async () => {
    const { service } = await harness();

    const editorState = await service.getState({
      actor: { userId: "user-grace" },
      deckId: "deck-sample",
    });
    expect(editorState).toMatchObject({
      access: "editor",
      capabilities: { edit: true, manage: false },
      collaborators: [
        {
          userId: "user-ada",
          name: "Ada Lovelace",
          email: "ada@example.test",
          role: "owner",
        },
        {
          userId: "user-grace",
          name: "Grace Hopper",
          email: "grace@example.test",
          role: "editor",
        },
      ],
    });

    await service.setCollaboratorByEmail({
      actor: { userId: "user-ada" },
      deckId: "deck-sample",
      email: "grace@example.test",
      role: "viewer",
    });
    await expect(
      service.getState({ actor: { userId: "user-grace" }, deckId: "deck-sample" }),
    ).resolves.toMatchObject({
      access: "viewer",
      capabilities: { edit: false, manage: false, view: true },
    });
  });

  it("enforces manage capability for collaborator changes", async () => {
    const { service } = await harness();
    await expect(
      service.setCollaboratorByEmail({
        actor: { userId: "user-grace" },
        deckId: "deck-sample",
        email: "ada@example.test",
        role: "viewer",
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);

    await expect(
      service.setCollaboratorByEmail({
        actor: { userId: "user-grace" },
        deckId: "deck-sample",
        email: "grace@example.test",
        role: "owner",
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
  });

  it("explains that unknown profiles must sign in once", async () => {
    const { service } = await harness();
    await expect(
      service.setCollaboratorByEmail({
        actor: { userId: "user-ada" },
        deckId: "deck-sample",
        email: "new.person@example.test",
        role: "viewer",
      }),
    ).rejects.toBeInstanceOf(UserMustSignInError);
  });

  it("limits organization visibility to actor memberships and retains a final owner", async () => {
    const { service } = await harness();
    await expect(
      service.setVisibility({
        actor: { userId: "user-ada" },
        deckId: "deck-sample",
        visibility: "organization",
        organizationId: "org-other",
      }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);

    await expect(
      service.removeCollaborator({
        actor: { userId: "user-ada" },
        deckId: "deck-sample",
        userId: "user-ada",
      }),
    ).rejects.toBeInstanceOf(LastOwnerError);
  });

  it("counts a seeded primary owner row exactly once while allowing a secondary owner demotion", async () => {
    const { permissions, service, storage } = await harness();
    const deck = await storage.getDeckById("deck-sample");
    if (!deck) {
      throw new Error("Expected seeded deck");
    }
    await expect(
      permissions.requireCanChangeCollaborator({
        actor: { userId: "user-ada" },
        deck,
        currentRole: "owner",
        nextRole: "editor",
      }),
    ).rejects.toBeInstanceOf(LastOwnerError);

    await service.setCollaboratorByEmail({
      actor: { userId: "user-ada" },
      deckId: deck.id,
      email: "grace@example.test",
      role: "owner",
    });
    await expect(
      permissions.requireCanChangeCollaborator({
        actor: { userId: "user-ada" },
        deck,
        currentRole: "owner",
        nextRole: "editor",
      }),
    ).resolves.toBeUndefined();
    await expect(
      service.setCollaboratorByEmail({
        actor: { userId: "user-ada" },
        deckId: deck.id,
        email: "grace@example.test",
        role: "editor",
      }),
    ).resolves.toMatchObject({ userId: "user-grace", role: "editor" });
  });

  it("counts a new deck primary owner without a collaborator row and permits secondary owner removal", async () => {
    const { decks, permissions, service, storage } = await harness();
    const created = await decks.createDeck({
      actor: { userId: "user-ada" },
      title: "Owner counting",
      visibility: "private",
      document: {
        schemaVersion: 1,
        pages: [{ id: "page-owner", template: "cover", title: "Owner counting", notes: "" }],
      },
    });
    await expect(storage.getDeckCollaborator(created.deck.id, "user-ada")).resolves.toBeNull();
    await expect(
      permissions.requireCanChangeCollaborator({
        actor: { userId: "user-ada" },
        deck: created.deck,
        currentRole: "owner",
        nextRole: null,
      }),
    ).rejects.toBeInstanceOf(LastOwnerError);

    await service.setCollaboratorByEmail({
      actor: { userId: "user-ada" },
      deckId: created.deck.id,
      email: "grace@example.test",
      role: "owner",
    });
    await expect(
      permissions.requireCanChangeCollaborator({
        actor: { userId: "user-ada" },
        deck: created.deck,
        currentRole: "owner",
        nextRole: null,
      }),
    ).resolves.toBeUndefined();
    await expect(
      service.removeCollaborator({
        actor: { userId: "user-ada" },
        deckId: created.deck.id,
        userId: "user-grace",
      }),
    ).resolves.toBe(true);
  });

  it("records sharing changes without email addresses or other profile content", async () => {
    const { service, storage } = await harness();
    await service.setCollaboratorByEmail({
      actor: { userId: "user-ada" },
      deckId: "deck-sample",
      email: "grace@example.test",
      role: "viewer",
    });

    const events = await storage.listAnalyticsEvents({ name: "sharing.changed" });
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events[0]?.properties)).not.toContain("example.test");
    expect(events[0]).toMatchObject({
      properties: {
        change: "collaborator.role_changed",
        userId: "user-grace",
        role: "viewer",
      },
    });
  });
});
