import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthenticationRequiredError } from "@/server/services/auth-service";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  listAssets: vi.fn(),
}));

vi.mock("@/server/auth", () => ({ requireIdentity: mocks.requireIdentity }));
vi.mock("@/server/container", () => ({ getServerContainer: mocks.getServerContainer }));

import { GET } from "./route";

const actor = { userId: "user-test" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.listAssets.mockResolvedValue([{ id: "asset-global", organizationId: null }]);
  mocks.getServerContainer.mockReturnValue({
    libraryService: { listAssets: mocks.listAssets },
  });
});

describe("GET /api/assets", () => {
  it("returns the actor's available asset library", async () => {
    const request = new Request("http://localhost/api/assets");
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mocks.listAssets).toHaveBeenCalledWith({ actor, organizationId: undefined });
  });

  it("requires authentication", async () => {
    mocks.requireIdentity.mockRejectedValue(new AuthenticationRequiredError());
    const response = await GET(new Request("http://localhost/api/assets"));

    expect(response.status).toBe(401);
    expect(mocks.listAssets).not.toHaveBeenCalled();
  });
});
