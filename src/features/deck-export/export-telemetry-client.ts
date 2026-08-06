import type { ExportFormat, ExportRecord } from "@/domain/entities";
import type { ApiDataPayload, ApiErrorPayload } from "@/features/decks/types";

export class ExportTelemetryError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, payload: ApiErrorPayload | null) {
    super(payload?.error.message ?? "The export could not be authorized.");
    this.name = "ExportTelemetryError";
    this.code = payload?.error.code ?? "request_failed";
    this.status = status;
  }
}

function isErrorPayload(value: unknown): value is ApiErrorPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "code" in value.error &&
    typeof value.error.code === "string"
  );
}

async function sendExportEvent(
  deckId: string,
  body:
    | { event: "started"; format: ExportFormat }
    | { event: "completed"; exportId: string }
    | { event: "failed"; exportId: string; error: string },
): Promise<ExportRecord> {
  const response = await fetch(`/api/decks/${encodeURIComponent(deckId)}/exports`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as
    | ApiDataPayload<ExportRecord>
    | ApiErrorPayload
    | null;
  if (!response.ok) {
    throw new ExportTelemetryError(response.status, isErrorPayload(payload) ? payload : null);
  }
  if (!payload || !("data" in payload)) {
    throw new ExportTelemetryError(response.status, null);
  }
  return payload.data;
}

export function startExportRecord(deckId: string, format: ExportFormat): Promise<ExportRecord> {
  return sendExportEvent(deckId, { event: "started", format });
}

export function completeExportRecord(deckId: string, exportId: string): Promise<ExportRecord> {
  return sendExportEvent(deckId, { event: "completed", exportId });
}

export function failExportRecord(
  deckId: string,
  exportId: string,
  error: string,
): Promise<ExportRecord> {
  return sendExportEvent(deckId, {
    event: "failed",
    exportId,
    error: error.trim().slice(0, 10_000) || "Browser export failed",
  });
}
