import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerContainer } from "@/server/container";
import { LastOwnerError } from "@/server/ports/errors";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  removeCollaborator: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  requireIdentity: mocks.requireIdentity,
}));

vi.mock("@/server/container", () => ({
  getServerContainer: mocks.getServerContainer,
}));

import { DELETE } from "./route";

const actor = { userId: "user-owner" };
const context = {
  params: Promise.resolve({ deckId: "deck-test", userId: "user-collaborator" }),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.removeCollaborator.mockResolvedValue(true);
  mocks.getServerContainer.mockReturnValue({
    sharingService: {
      removeCollaborator: mocks.removeCollaborator,
    },
  } as unknown as ServerContainer);
});

describe("DELETE /api/decks/[deckId]/sharing/collaborators/[userId]", () => {
  it("removes a collaborator by user id", async () => {
    const response = await DELETE(
      new Request("http://localhost/api/decks/deck-test/sharing/collaborators/user-collaborator", {
        method: "DELETE",
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(mocks.removeCollaborator).toHaveBeenCalledWith({
      actor,
      deckId: "deck-test",
      userId: "user-collaborator",
    });
    await expect(response.json()).resolves.toEqual({ data: { removed: true } });
  });

  it("protects the final owner", async () => {
    mocks.removeCollaborator.mockRejectedValue(new LastOwnerError("deck-test"));
    const response = await DELETE(
      new Request("http://localhost/api/decks/deck-test/sharing/collaborators/user-owner", {
        method: "DELETE",
      }),
      {
        params: Promise.resolve({ deckId: "deck-test", userId: "user-owner" }),
      },
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "last_owner" },
    });
  });
});
