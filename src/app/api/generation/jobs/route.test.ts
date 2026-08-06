import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GenerationJob } from "@/domain/entities";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  createJob: vi.fn(),
}));

vi.mock("@/server/auth", () => ({ requireIdentity: mocks.requireIdentity }));
vi.mock("@/server/container", () => ({ getServerContainer: mocks.getServerContainer }));

import { POST } from "./route";

const actor = { userId: "user-test" };
const job: GenerationJob = {
  id: "job-test",
  actorId: actor.userId,
  organizationId: null,
  title: "Generated title",
  deckId: "deck-test",
  resultRevision: 1,
  prompt: "A useful source brief.",
  themeId: "theme-test",
  coverAssetId: null,
  pageCount: 6,
  visibility: "private",
  idempotencyKey: "request-key-123",
  status: "succeeded",
  error: null,
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:02.000Z",
  startedAt: "2026-04-01T00:00:01.000Z",
  completedAt: "2026-04-01T00:00:02.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.createJob.mockResolvedValue({ job, created: true });
  mocks.getServerContainer.mockReturnValue({
    generationService: { createJob: mocks.createJob },
  });
});

describe("POST /api/generation/jobs", () => {
  it("validates and creates an authenticated generation job", async () => {
    const request = new Request("http://localhost/api/generation/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: job.title,
        prompt: job.prompt,
        themeId: job.themeId,
        pageCount: job.pageCount,
        idempotencyKey: job.idempotencyKey,
        visibility: job.visibility,
      }),
    });
    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(response.headers.get("Idempotency-Replayed")).toBe("false");
    expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
    expect(mocks.createJob).toHaveBeenCalledWith(
      expect.objectContaining({ actor, themeId: job.themeId, pageCount: 6 }),
    );
  });

  it("returns an idempotent replay without creating another resource response", async () => {
    mocks.createJob.mockResolvedValue({ job, created: false });
    const response = await POST(
      new Request("http://localhost/api/generation/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: job.title,
          prompt: job.prompt,
          themeId: job.themeId,
          pageCount: job.pageCount,
          idempotencyKey: job.idempotencyKey,
          visibility: job.visibility,
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Idempotency-Replayed")).toBe("true");
  });

  it("rejects unsupported page counts before invoking the service", async () => {
    const response = await POST(
      new Request("http://localhost/api/generation/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: job.title,
          prompt: job.prompt,
          themeId: job.themeId,
          pageCount: 20,
          idempotencyKey: job.idempotencyKey,
          visibility: "private",
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.createJob).not.toHaveBeenCalled();
  });
});
