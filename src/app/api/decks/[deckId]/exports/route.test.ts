import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerContainer } from "@/server/container";
import { PermissionDeniedError } from "@/server/ports/errors";

const mocks = vi.hoisted(() => ({
  requireIdentity: vi.fn(),
  getServerContainer: vi.fn(),
  startExport: vi.fn(),
  finishExport: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  requireIdentity: mocks.requireIdentity,
}));

vi.mock("@/server/container", () => ({
  getServerContainer: mocks.getServerContainer,
}));

import { POST } from "./route";

const actor = { userId: "user-test" };
const context = { params: Promise.resolve({ deckId: "deck-test" }) };
const started = {
  id: "export-test",
  deckId: "deck-test",
  deckRevision: 3,
  actorId: actor.userId,
  format: "html",
  status: "started",
  error: null,
  createdAt: "2026-04-01T00:00:00.000Z",
  completedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireIdentity.mockResolvedValue(actor);
  mocks.startExport.mockResolvedValue(started);
  mocks.finishExport.mockResolvedValue({
    ...started,
    status: "completed",
    completedAt: "2026-04-01T00:00:01.000Z",
  });
  mocks.getServerContainer.mockReturnValue({
    exportService: {
      startExport: mocks.startExport,
      finishExport: mocks.finishExport,
    },
  } as unknown as ServerContainer);
});

describe("/api/decks/[deckId]/exports", () => {
  it("authenticates and accepts all supported browser formats", async () => {
    for (const format of ["pptx", "pdf", "html"]) {
      const request = new Request("http://localhost/api/decks/deck-test/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "started", format }),
      });
      const response = await POST(request, context);

      expect(response.status).toBe(201);
      expect(mocks.requireIdentity).toHaveBeenCalledWith(request);
      expect(mocks.startExport).toHaveBeenCalledWith({
        actor,
        deckId: "deck-test",
        format,
      });
    }
  });

  it("rejects unsupported formats before writing telemetry", async () => {
    const response = await POST(
      new Request("http://localhost/api/decks/deck-test/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "started", format: "keynote" }),
      }),
      context,
    );

    expect(response.status).toBe(400);
    expect(mocks.startExport).not.toHaveBeenCalled();
  });

  it("maps export capability failures to 403", async () => {
    mocks.startExport.mockRejectedValue(new PermissionDeniedError("export", "deck-test"));
    const response = await POST(
      new Request("http://localhost/api/decks/deck-test/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "started", format: "pptx" }),
      }),
      context,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "permission_denied" },
    });
  });
});
