import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DeckMetadata, DeckRevision } from "@/domain/entities";
import type { ServerContainer } from "@/server/container";
import { PermissionDeniedError, RevisionConflictError } from "@/server/ports/errors";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  readDeck: vi.fn(),
  updateDeck: vi.fn(),
  deleteDeck: vi.fn(),
  effectiveRole: vi.fn(),
  getOrganizationMembership: vi.fn(),
  getThemeById: vi.fn(),
  getAssetById: vi.fn(),
  listThemes: vi.fn(),
  listAssets: vi.fn(),
  requireTheme: vi.fn(),
  requireAssets: vi.fn(),
  recordAnalytics: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  requireIdentity: mocks.requireIdentity,
}));

vi.mock("@/server/container", () => ({
  getServerContainer: mocks.getServerContainer,
}));

import { DELETE, GET, PATCH } from "./route";

const actor = { userId: "user-test", organizationId: "org-test" };
const context = { params: Promise.resolve({ deckId: "deck-test" }) };

const deck: DeckMetadata = {
  id: "deck-test",
  ownerId: actor.userId,
  organizationId: null,
  title: "Before",
  description: null,
  visibility: "private",
  themeId: null,
  currentRevision: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: null,
};

const revision: DeckRevision = {
  id: "revision-one",
  deckId: deck.id,
  revision: 1,
  document: {
    schemaVersion: 1,
    pages: [{ id: "page-one", template: "cover", title: "Before", notes: "" }],
  },
  createdBy: actor.userId,
  createdAt: deck.createdAt,
  message: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.readDeck.mockResolvedValue({ deck, revision });
  mocks.updateDeck.mockResolvedValue({
    deck: { ...deck, title: "After", currentRevision: 2 },
    revision: { ...revision, id: "revision-two", revision: 2 },
  });
  mocks.deleteDeck.mockResolvedValue({ ...deck, deletedAt: "2026-02-01T00:00:00.000Z" });
  mocks.effectiveRole.mockResolvedValue("owner");
  mocks.getThemeById.mockResolvedValue(null);
  mocks.getAssetById.mockResolvedValue(null);
  mocks.listThemes.mockResolvedValue([]);
  mocks.listAssets.mockResolvedValue([]);
  mocks.getServerContainer.mockReturnValue({
    deckService: {
      readDeck: mocks.readDeck,
      updateDeck: mocks.updateDeck,
      deleteDeck: mocks.deleteDeck,
    },
    deckPermissionService: {
      effectiveRole: mocks.effectiveRole,
    },
    storage: {
      getOrganizationMembership: mocks.getOrganizationMembership,
      getThemeById: mocks.getThemeById,
      getAssetById: mocks.getAssetById,
    },
    libraryService: {
      listThemes: mocks.listThemes,
      listAssets: mocks.listAssets,
      requireTheme: mocks.requireTheme,
      requireAssets: mocks.requireAssets,
    },
    analyticsService: {
      record: mocks.recordAnalytics,
    },
  } as unknown as ServerContainer);
});

describe("/api/decks/[deckId]", () => {
  it("returns editor resources with the authenticated deck detail", async () => {
    const response = await GET(new Request("http://localhost/api/decks/deck-test"), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        deck,
        revision,
        access: "owner",
        theme: null,
        themes: [],
        assets: [],
      },
    });
    expect(mocks.recordAnalytics).toHaveBeenCalledWith({
      actor,
      organizationId: "org-test",
      name: "deck.opened",
      properties: { deckId: deck.id, revision: revision.revision },
    });
  });

  it("reauthenticates and uses the existing document for metadata-only updates", async () => {
    const request = new Request("http://localhost/api/decks/deck-test", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, title: "After" }),
    });
    const response = await PATCH(request, context);

    expect(response.status).toBe(200);
    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(mocks.readDeck).toHaveBeenCalledWith({ actor, deckId: deck.id });
    expect(mocks.updateDeck).toHaveBeenCalledWith(
      expect.objectContaining({
        actor,
        deckId: deck.id,
        expectedRevision: 1,
        document: revision.document,
        metadata: expect.objectContaining({ title: "After" }),
      }),
    );
  });

  it("validates selected themes and referenced assets before saving a revision", async () => {
    const nextDocument = {
      ...revision.document,
      pages: [
        {
          id: "page-one",
          template: "cover" as const,
          title: "After",
          backgroundAssetId: "asset-cover",
          notes: "",
        },
      ],
    };
    const request = new Request("http://localhost/api/decks/deck-test", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expectedRevision: 1,
        themeId: "theme-selected",
        document: nextDocument,
      }),
    });
    const response = await PATCH(request, context);

    expect(response.status).toBe(200);
    expect(mocks.requireTheme).toHaveBeenCalledWith(actor, "theme-selected", undefined);
    expect(mocks.requireAssets).toHaveBeenCalledWith(actor, ["asset-cover"], undefined);
    expect(mocks.updateDeck).toHaveBeenCalledWith(
      expect.objectContaining({
        document: nextDocument,
        metadata: expect.objectContaining({ themeId: "theme-selected" }),
      }),
    );
  });

  it("maps optimistic revision conflicts to 409 with revision details", async () => {
    mocks.updateDeck.mockRejectedValue(new RevisionConflictError(deck.id, 1, 2));
    const response = await PATCH(
      new Request("http://localhost/api/decks/deck-test", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: 1, title: "Stale update" }),
      }),
      context,
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: "revision_conflict",
        details: { actualRevision: 2, expectedRevision: 1 },
      },
    });
  });

  it("maps DeckService authorization failures on delete to 403", async () => {
    mocks.deleteDeck.mockRejectedValue(new PermissionDeniedError("manage", deck.id));
    const request = new Request("http://localhost/api/decks/deck-test", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1 }),
    });
    const response = await DELETE(request, context);

    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "permission_denied" },
    });
  });
});
