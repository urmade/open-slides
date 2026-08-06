import type { DeckDocumentV1 } from "@/domain/deck-document";
import type { DeckCollaboratorRole, DeckVisibility } from "@/domain/entities";
import type {
  ApiDataPayload,
  ApiErrorPayload,
  DeckDetail,
  DeckSharingState,
  DeckSummary,
  SharingCollaborator,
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

export async function getDeckSharing(deckId: string): Promise<DeckSharingState> {
  const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}/sharing`, {
    headers: { Accept: "application/json" },
  });
  return readPayload<DeckSharingState>(response);
}

export async function updateDeckVisibility(input: {
  deckId: string;
  visibility: DeckVisibility;
  organizationId: string | null;
}): Promise<DeckSharingState> {
  const response = await fetch(`/api/decks/${encodeURIComponent(input.deckId)}/sharing`, {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      visibility: input.visibility,
      organizationId: input.organizationId,
    }),
  });
  return readPayload<DeckSharingState>(response);
}

export async function setDeckCollaborator(input: {
  deckId: string;
  email: string;
  role: DeckCollaboratorRole;
}): Promise<SharingCollaborator> {
  const response = await fetch(
    `/api/decks/${encodeURIComponent(input.deckId)}/sharing/collaborators`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: input.email, role: input.role }),
    },
  );
  return readPayload<SharingCollaborator>(response);
}

export async function removeDeckCollaborator(input: {
  deckId: string;
  userId: string;
}): Promise<boolean> {
  const response = await fetch(
    `/api/decks/${encodeURIComponent(input.deckId)}/sharing/collaborators/${encodeURIComponent(input.userId)}`,
    {
      method: "DELETE",
      headers: { Accept: "application/json" },
    },
  );
  const result = await readPayload<{ removed: boolean }>(response);
  return result.removed;
}
