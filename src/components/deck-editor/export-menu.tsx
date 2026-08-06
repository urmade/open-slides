"use client";

import {
  ChevronDown,
  Code2,
  Download,
  Presentation as FilePresentation,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { DeckDocumentV1 } from "@/domain/deck-document";
import type { Asset, ExportFormat, Theme } from "@/domain/entities";
import { documentToSlideModule } from "@/features/deck-export/adapter";
import { browserSupportsExport, runBrowserExport } from "@/features/deck-export/browser-export";
import {
  completeExportRecord,
  ExportTelemetryError,
  failExportRecord,
  startExportRecord,
} from "@/features/deck-export/export-telemetry-client";
import type { BrowserExportProgress } from "@/features/deck-export/types";

type ExportMenuProps = {
  deckId: string;
  title: string;
  document: DeckDocumentV1;
  theme: Theme | null;
  assets: Asset[];
  disabledReason?: string;
};

type ExportUiState =
  | { status: "idle" }
  | { status: "running"; progress: BrowserExportProgress }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

const INITIAL_PROGRESS: Record<ExportFormat, BrowserExportProgress> = {
  pptx: { format: "pptx", phase: "preparing", current: 0, total: 0, percent: 0 },
  pdf: { format: "pdf", phase: "preparing", current: 0, total: 0, percent: 0 },
  html: { format: "html", phase: "preparing", current: 0, total: 0, percent: 0 },
};

const EXPORT_OPTIONS = [
  {
    format: "pptx" as const,
    label: "Editable PowerPoint",
    description: "Native text, shapes, and images",
    Icon: FilePresentation,
  },
  {
    format: "pdf" as const,
    label: "PDF",
    description: "Open the browser print dialog",
    Icon: FileText,
  },
  {
    format: "html" as const,
    label: "HTML",
    description: "Portable page or ZIP bundle",
    Icon: Code2,
  },
];

function exportErrorMessage(error: unknown, format: ExportFormat): string {
  if (error instanceof ExportTelemetryError && error.status === 403) {
    return "You no longer have permission to export this deck.";
  }
  if (error instanceof ExportTelemetryError && error.status === 401) {
    return "Your session expired. Sign in again before exporting.";
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return `${format.toUpperCase()} export failed in this browser.`;
}

function progressLabel(progress: BrowserExportProgress): string {
  if (progress.phase === "printing") {
    return "Waiting for the print dialog…";
  }
  if (progress.phase === "generating") {
    return `Generating ${progress.format.toUpperCase()}…`;
  }
  const pages =
    progress.total > 0 ? ` · ${Math.min(progress.current, progress.total)}/${progress.total}` : "";
  return `${Math.round(progress.percent)}%${pages}`;
}

export function ExportMenu({
  deckId,
  title,
  document,
  theme,
  assets,
  disabledReason,
}: ExportMenuProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [state, setState] = useState<ExportUiState>({ status: "idle" });
  const [supported, setSupported] = useState<Record<ExportFormat, boolean>>({
    pptx: false,
    pdf: false,
    html: false,
  });
  const isRunning = state.status === "running";

  useEffect(() => {
    setSupported({
      pptx: browserSupportsExport("pptx"),
      pdf: browserSupportsExport("pdf"),
      html: browserSupportsExport("html"),
    });
  }, []);

  const startExport = async (format: ExportFormat) => {
    if (isRunning || disabledReason || !supported[format]) {
      return;
    }
    detailsRef.current?.removeAttribute("open");
    setState({ status: "running", progress: INITIAL_PROGRESS[format] });
    let recordId: string | undefined;
    let browserExportCompleted = false;

    try {
      const slide = documentToSlideModule({ document, title, theme, assets });
      const record = await startExportRecord(deckId, format);
      recordId = record.id;
      const result = await runBrowserExport({
        format,
        slide,
        onProgress: (progress) => setState({ status: "running", progress }),
      });
      browserExportCompleted = true;
      try {
        await completeExportRecord(deckId, record.id);
      } catch {
        setState({
          status: "error",
          message: `${result.filename} was created, but its completion could not be recorded.`,
        });
        return;
      }
      const fallbackMessage =
        result.fallbackCount > 0
          ? ` ${result.fallbackCount} complex element${result.fallbackCount === 1 ? "" : "s"} used raster fallback.`
          : "";
      setState({
        status: "success",
        message: `${result.filename} created.${fallbackMessage}`,
      });
    } catch (error) {
      const message = exportErrorMessage(error, format);
      if (recordId && !browserExportCompleted) {
        await failExportRecord(deckId, recordId, message).catch(() => undefined);
      }
      setState({ status: "error", message });
    }
  };

  return (
    <div className="editor-export">
      <details ref={detailsRef} className="editor-export-menu">
        <summary
          aria-label="Export deck"
          aria-disabled={Boolean(disabledReason) || isRunning}
          title={disabledReason}
        >
          {isRunning ? (
            <LoaderCircle className="editor-export-spinner" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          <span>Export</span>
          <ChevronDown aria-hidden="true" />
        </summary>
        <div className="editor-export-popover">
          <strong>Export presentation</strong>
          {EXPORT_OPTIONS.map(({ format, label, description, Icon }) => (
            <button
              key={format}
              type="button"
              disabled={Boolean(disabledReason) || isRunning || !supported[format]}
              onClick={() => void startExport(format)}
            >
              <Icon aria-hidden="true" />
              <span>
                <strong>{label}</strong>
                <small>{supported[format] ? description : "Unavailable in this browser"}</small>
              </span>
            </button>
          ))}
          {disabledReason ? <p>{disabledReason}</p> : null}
        </div>
      </details>
      {state.status !== "idle" ? (
        <div
          className={`editor-export-status is-${state.status}`}
          role={state.status === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {state.status === "running" ? (
            <>
              <span>{progressLabel(state.progress)}</span>
              <progress max={100} value={state.progress.percent}>
                {Math.round(state.progress.percent)}%
              </progress>
            </>
          ) : (
            <>
              <span>{state.message}</span>
              <button type="button" onClick={() => setState({ status: "idle" })}>
                Dismiss
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
