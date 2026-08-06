import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerContainer } from "@/server/container";
import { UserMustSignInError } from "@/server/ports/errors";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  setCollaboratorByEmail: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  requireIdentity: mocks.requireIdentity,
}));

vi.mock("@/server/container", () => ({
  getServerContainer: mocks.getServerContainer,
}));

import { PUT } from "./route";

const actor = { userId: "user-owner" };
const context = { params: Promise.resolve({ deckId: "deck-test" }) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.setCollaboratorByEmail.mockResolvedValue({
    userId: "user-grace",
    name: "Grace Hopper",
    email: "grace@example.test",
    role: "editor",
    isPrimaryOwner: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
  mocks.getServerContainer.mockReturnValue({
    sharingService: {
      setCollaboratorByEmail: mocks.setCollaboratorByEmail,
    },
  } as unknown as ServerContainer);
});

describe("/api/decks/[deckId]/sharing/collaborators", () => {
  it("adds or updates an existing profile by email and returns enriched identity data", async () => {
    const request = new Request("http://localhost/api/decks/deck-test/sharing/collaborators", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "grace@example.test", role: "editor" }),
    });
    const response = await PUT(request, context);

    expect(response.status).toBe(200);
    expect(mocks.setCollaboratorByEmail).toHaveBeenCalledWith({
      actor,
      deckId: "deck-test",
      email: "grace@example.test",
      role: "editor",
    });
    await expect(response.json()).resolves.toMatchObject({
      data: { name: "Grace Hopper", email: "grace@example.test", role: "editor" },
    });
  });

  it("returns the must-sign-in-once error for an unknown profile", async () => {
    mocks.setCollaboratorByEmail.mockRejectedValue(
      new UserMustSignInError("new.person@example.test"),
    );
    const response = await PUT(
      new Request("http://localhost/api/decks/deck-test/sharing/collaborators", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new.person@example.test", role: "viewer" }),
      }),
      context,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "user_must_sign_in",
        message: "This person must sign in once before you can share with them",
      },
    });
  });
});
