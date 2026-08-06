import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  listThemes: vi.fn(),
}));

vi.mock("@/server/auth", () => ({ requireIdentity: mocks.requireIdentity }));
vi.mock("@/server/container", () => ({ getServerContainer: mocks.getServerContainer }));

import { GET } from "./route";

const actor = { userId: "user-test" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.listThemes.mockResolvedValue([{ id: "theme-global", organizationId: null }]);
  mocks.getServerContainer.mockReturnValue({
    libraryService: { listThemes: mocks.listThemes },
  });
});

describe("GET /api/themes", () => {
  it("returns only themes selected by the actor-aware library service", async () => {
    const request = new Request("http://localhost/api/themes?organizationId=org-analytical-engine");
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(mocks.listThemes).toHaveBeenCalledWith({
      actor,
      organizationId: "org-analytical-engine",
    });
  });
});
