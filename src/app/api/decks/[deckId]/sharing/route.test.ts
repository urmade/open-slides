import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerContainer } from "@/server/container";
import { PermissionDeniedError } from "@/server/ports/errors";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  getState: vi.fn(),
  setVisibility: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  requireIdentity: mocks.requireIdentity,
}));

vi.mock("@/server/container", () => ({
  getServerContainer: mocks.getServerContainer,
}));

import { GET, PATCH } from "./route";

const actor = { userId: "user-test" };
const context = { params: Promise.resolve({ deckId: "deck-test" }) };
const state = {
  deckId: "deck-test",
  visibility: "private",
  organizationId: null,
  access: "owner",
  capabilities: { view: true, present: true, export: true, edit: true, manage: true },
  organizations: [{ id: "org-test", name: "Test Org", slug: "test-org" }],
  collaborators: [
    {
      userId: "user-test",
      name: "Test User",
      email: "test@example.test",
      role: "owner",
      isPrimaryOwner: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.getState.mockResolvedValue(state);
  mocks.setVisibility.mockResolvedValue({
    ...state,
    visibility: "organization",
    organizationId: "org-test",
  });
  mocks.getServerContainer.mockReturnValue({
    sharingService: {
      getState: mocks.getState,
      setVisibility: mocks.setVisibility,
    },
  } as unknown as ServerContainer);
});

describe("/api/decks/[deckId]/sharing", () => {
  it("authenticates and returns enriched sharing state", async () => {
    const request = new Request("http://localhost/api/decks/deck-test/sharing");
    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(mocks.getState).toHaveBeenCalledWith({ actor, deckId: "deck-test" });
    await expect(response.json()).resolves.toMatchObject({
      data: {
        collaborators: [{ name: "Test User", email: "test@example.test", role: "owner" }],
      },
    });
  });

  it("updates only private or organization visibility", async () => {
    const request = new Request("http://localhost/api/decks/deck-test/sharing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility: "organization", organizationId: "org-test" }),
    });
    const response = await PATCH(request, context);

    expect(response.status).toBe(200);
    expect(mocks.setVisibility).toHaveBeenCalledWith({
      actor,
      deckId: "deck-test",
      visibility: "organization",
      organizationId: "org-test",
    });

    const publicResponse = await PATCH(
      new Request("http://localhost/api/decks/deck-test/sharing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: "public", linkAccess: true }),
      }),
      context,
    );
    expect(publicResponse.status).toBe(400);
    expect(mocks.setVisibility).toHaveBeenCalledTimes(1);
  });

  it("maps permission failures to 403", async () => {
    mocks.setVisibility.mockRejectedValue(new PermissionDeniedError("manage", "deck-test"));
    const response = await PATCH(
      new Request("http://localhost/api/decks/deck-test/sharing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: "private" }),
      }),
      context,
    );
    expect(response.status).toBe(403);
  });
});
