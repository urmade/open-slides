import type { DeckDocumentV1 } from "@/domain/deck-document";
import type {
  ApiDataPayload,
  ApiErrorPayload,
  DeckDetail,
  DeckSummary,
} from "@/features/decks/types";

export class DeckClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(status: number, payload: ApiErrorPayload | null) {
    super(payload?.error.message ?? "The deck request could not be completed");
    this.name = "DeckClientError";
    this.code = payload?.error.code ?? "request_failed";
    this.status = status;
    this.details = payload?.error.details;
  }
}

function isErrorPayload(payload: unknown): payload is ApiErrorPayload {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "object" &&
    payload.error !== null &&
    "code" in payload.error &&
    typeof payload.error.code === "string"
  );
}

async function readPayload<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as
    | ApiDataPayload<T>
    | ApiErrorPayload
    | null;
  if (!response.ok) {
    throw new DeckClientError(response.status, isErrorPayload(payload) ? payload : null);
  }
  if (!payload || !("data" in payload)) {
    throw new DeckClientError(response.status, null);
  }
  return payload.data;
}

export async function getDeckDetail(deckId: string): Promise<DeckDetail> {
  const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}`, {
    headers: { Accept: "application/json" },
  });
  return readPayload<DeckDetail>(response);
}

export async function saveDeckDocument(input: {
  deckId: string;
  expectedRevision: number;
  document: DeckDocumentV1;
  themeId: string | null;
}): Promise<DeckSummary> {
  const response = await fetch(`/api/decks/${encodeURIComponent(input.deckId)}`, {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      expectedRevision: input.expectedRevision,
      document: input.document,
      themeId: input.themeId,
      message: "Autosaved editor changes",
    }),
  });
  return readPayload<DeckSummary>(response);
}
