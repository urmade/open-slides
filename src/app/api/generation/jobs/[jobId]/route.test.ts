import { beforeEach, describe, expect, it, vi } from "vitest";

import { PermissionDeniedError } from "@/server/ports/errors";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  getJob: vi.fn(),
}));

vi.mock("@/server/auth", () => ({ requireIdentity: mocks.requireIdentity }));
vi.mock("@/server/container", () => ({ getServerContainer: mocks.getServerContainer }));

import { GET } from "./route";

const actor = { userId: "user-test" };
const context = { params: Promise.resolve({ jobId: "job-test" }) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.getJob.mockResolvedValue({ id: "job-test", actorId: actor.userId, status: "running" });
  mocks.getServerContainer.mockReturnValue({
    generationService: { getJob: mocks.getJob },
  });
});

describe("GET /api/generation/jobs/[jobId]", () => {
  it("delegates actor-scoped job reads to the generation service", async () => {
    const request = new Request("http://localhost/api/generation/jobs/job-test");
    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(mocks.getJob).toHaveBeenCalledWith({ actor, jobId: "job-test" });
  });

  it("does not expose jobs that fail actor permission checks", async () => {
    mocks.getJob.mockRejectedValue(new PermissionDeniedError("view", "job-test"));
    const response = await GET(
      new Request("http://localhost/api/generation/jobs/job-test"),
      context,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "permission_denied" },
    });
  });
});
