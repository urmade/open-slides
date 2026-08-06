import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DeckMetadata, DeckRevision } from "@/domain/entities";
import type { ServerContainer } from "@/server/container";
import { AuthenticationRequiredError } from "@/server/services/auth-service";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  listDecks: vi.fn(),
  createDeck: vi.fn(),
  effectiveRole: vi.fn(),
  getOrganizationMembership: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  requireIdentity: mocks.requireIdentity,
}));

vi.mock("@/server/container", () => ({
  getServerContainer: mocks.getServerContainer,
}));

import { GET, POST } from "./route";

const actor = {
  userId: "user-test",
  user: {
    id: "user-test",
    email: "test@example.test",
    name: "Test User",
    avatarUrl: null,
    passportIssuer: "https://passport.example.test",
    passportSubject: "subject-test",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
};

const deck: DeckMetadata = {
  id: "deck-test",
  ownerId: actor.userId,
  organizationId: null,
  title: "A test deck",
  description: null,
  visibility: "private",
  themeId: null,
  currentRevision: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: null,
};

const revision: DeckRevision = {
  id: "revision-test",
  deckId: deck.id,
  revision: 1,
  document: {
    schemaVersion: 1,
    pages: [{ id: "page-test", template: "cover", title: deck.title, notes: "" }],
  },
  createdBy: actor.userId,
  createdAt: deck.createdAt,
  message: "Created blank deck",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.listDecks.mockResolvedValue([deck]);
  mocks.createDeck.mockResolvedValue({ deck, revision });
  mocks.effectiveRole.mockResolvedValue("owner");
  mocks.getOrganizationMembership.mockResolvedValue(null);
  mocks.getServerContainer.mockReturnValue({
    deckService: {
      listDecks: mocks.listDecks,
      createDeck: mocks.createDeck,
    },
    deckPermissionService: {
      effectiveRole: mocks.effectiveRole,
    },
    storage: {
      getOrganizationMembership: mocks.getOrganizationMembership,
    },
  } as unknown as ServerContainer);
});

describe("/api/decks", () => {
  it("reauthenticates and returns only the service-provided accessible decks", async () => {
    const request = new Request("http://localhost/api/decks");
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(mocks.listDecks).toHaveBeenCalledWith({ actor });
    await expect(response.json()).resolves.toMatchObject({
      data: [{ id: deck.id, access: "owner" }],
    });
  });

  it("validates create input and delegates a blank document to DeckService", async () => {
    const request = new Request("http://localhost/api/decks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "A test deck", visibility: "private" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(mocks.createDeck).toHaveBeenCalledWith(
      expect.objectContaining({
        actor,
        title: "A test deck",
        visibility: "private",
        document: expect.objectContaining({
          schemaVersion: 1,
          pages: [expect.objectContaining({ template: "cover", title: "A test deck" })],
        }),
      }),
    );
  });

  it("returns 400 for invalid input before calling DeckService", async () => {
    const request = new Request("http://localhost/api/decks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "", visibility: "organization" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mocks.createDeck).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "validation_error" },
    });
  });

  it("maps missing Passport identity to 401", async () => {
    mocks.requireIdentity.mockRejectedValue(new AuthenticationRequiredError());
    const response = await GET(new Request("http://localhost/api/decks"));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "authentication_required",
        message: "Authentication is required",
      },
    });
  });
});
