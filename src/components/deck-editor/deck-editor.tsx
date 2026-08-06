"use client";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  LoaderCircle,
  PanelRight,
  Presentation,
  Redo2,
  Save,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { DeckDocumentV1Schema, type DeckPage } from "@/domain/deck-document";
import {
  DeckClientError,
  getDeckDetail,
  saveDeckDocument,
} from "@/features/deck-editor/deck-client";
import {
  createEditorState,
  type EditorState,
  editorReducer,
} from "@/features/deck-editor/editor-state";
import {
  deletePage,
  duplicatePage,
  reorderPage,
  replacePage,
} from "@/features/deck-editor/page-operations";
import { toRenderAssets } from "@/features/deck-editor/rendering";
import type { DeckDetail } from "@/features/decks/types";
import { ExportMenu } from "./export-menu";
import { OverviewGrid } from "./overview-grid";
import { PropertyPanel } from "./property-panel";
import { SharingDialog } from "./sharing-dialog";
import { SlideCanvas } from "./slide-canvas";
import { StructuredSlide } from "./structured-slide";
import { ThumbnailRail } from "./thumbnail-rail";

type DeckEditorProps = {
  deckId: string;
};

function saveStatusLabel(state: EditorState): string {
  switch (state.saveStatus) {
    case "saved":
      return `Saved · R${state.revision}`;
    case "dirty":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "error":
      return "Save failed";
    case "conflict":
      return "Revision conflict";
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.matches("input, textarea, select") || target.isContentEditable)
  );
}

function exportDisabledReason(state: EditorState): string | undefined {
  switch (state.saveStatus) {
    case "saved":
      return undefined;
    case "dirty":
    case "saving":
      return "Wait for changes to finish saving before exporting.";
    case "error":
      return "Resolve the save error before exporting.";
    case "conflict":
      return "Resolve the revision conflict before exporting.";
  }
}

export function DeckEditor({ deckId }: DeckEditorProps) {
  const [detail, setDetail] = useState<DeckDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getDeckDetail(deckId)
      .then((nextDetail) => {
        if (active) {
          setDetail(nextDetail);
          setError(null);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "The deck could not be loaded");
        }
      });
    return () => {
      active = false;
    };
  }, [deckId]);

  if (error) {
    return (
      <section className="editor-load-state" role="alert">
        <span>Deck unavailable</span>
        <h1>We could not open this presentation.</h1>
        <p>{error}</p>
        <Link href="/decks" className="secondary-button">
          Back to decks
        </Link>
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="editor-load-state" aria-label="Loading deck">
        <LoaderCircle className="editor-loader" aria-hidden="true" />
        <span>Opening deck</span>
        <h1>Preparing the editor…</h1>
      </section>
    );
  }

  return <DeckEditorWorkspace initialDetail={detail} />;
}

export function DeckEditorWorkspace({ initialDetail }: { initialDetail: DeckDetail }) {
  const [state, dispatch] = useReducer(
    editorReducer,
    createEditorState(
      initialDetail.revision.document,
      initialDetail.deck.currentRevision,
      initialDetail.deck.themeId,
    ),
  );
  const [current, setCurrent] = useState(0);
  const [access, setAccess] = useState(initialDetail.access);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [resources, setResources] = useState(() => ({
    themes: initialDetail.themes,
    assets: initialDetail.assets,
  }));
  const saveInFlightRef = useRef(false);
  const viewportRef = useRef<HTMLElement>(null);
  const wheelDeadlineRef = useRef(0);
  const canEdit = access === "owner" || access === "editor";
  const pages = state.document.pages;
  const page = pages[current] ?? pages[0];
  const selectedTheme =
    resources.themes.find((theme) => theme.id === state.themeId) ??
    (initialDetail.theme?.id === state.themeId ? initialDetail.theme : null);
  const tokens = selectedTheme?.tokens ?? null;
  const renderAssets = toRenderAssets(resources.assets);

  const goTo = useCallback(
    (index: number) => {
      setCurrent(Math.max(0, Math.min(pages.length - 1, index)));
    },
    [pages.length],
  );

  const saveSnapshot = useCallback(
    async (snapshot: EditorState) => {
      if (!canEdit || saveInFlightRef.current || snapshot.saveStatus !== "dirty") {
        return;
      }
      const parsed = DeckDocumentV1Schema.safeParse(snapshot.document);
      if (!parsed.success) {
        dispatch({
          type: "save-error",
          sequence: snapshot.sequence,
          message: parsed.error.issues[0]?.message ?? "The slide content is invalid",
        });
        return;
      }

      saveInFlightRef.current = true;
      dispatch({ type: "save-start" });
      try {
        const result = await saveDeckDocument({
          deckId: initialDetail.deck.id,
          expectedRevision: snapshot.revision,
          document: parsed.data,
          themeId: snapshot.themeId,
        });
        dispatch({
          type: "save-success",
          sequence: snapshot.sequence,
          revision: result.currentRevision,
        });
      } catch (saveError) {
        if (saveError instanceof DeckClientError && saveError.code === "revision_conflict") {
          const details = saveError.details as { actualRevision?: unknown } | undefined;
          const actualRevision =
            typeof details?.actualRevision === "number"
              ? details.actualRevision
              : snapshot.revision + 1;
          dispatch({
            type: "save-conflict",
            sequence: snapshot.sequence,
            actualRevision,
          });
        } else {
          dispatch({
            type: "save-error",
            sequence: snapshot.sequence,
            message: saveError instanceof Error ? saveError.message : "Autosave failed",
          });
        }
      } finally {
        saveInFlightRef.current = false;
      }
    },
    [canEdit, initialDetail.deck.id],
  );

  useEffect(() => {
    if (!canEdit || state.saveStatus !== "dirty") {
      return;
    }
    const timeout = window.setTimeout(() => {
      void saveSnapshot(state);
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [canEdit, saveSnapshot, state]);

  useEffect(() => {
    if (current >= pages.length) {
      setCurrent(Math.max(0, pages.length - 1));
    }
  }, [current, pages.length]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && canEdit && event.key.toLowerCase() === "z") {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? "redo" : "undo" });
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        goTo(current + 1);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        goTo(current - 1);
      } else if (event.key.toLowerCase() === "o") {
        event.preventDefault();
        setOverviewOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, current, goTo]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const handleWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 18 || Date.now() < wheelDeadlineRef.current) {
        return;
      }
      event.preventDefault();
      wheelDeadlineRef.current = Date.now() + 420;
      goTo(current + (event.deltaY > 0 ? 1 : -1));
    };
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [current, goTo]);

  const editDocument = (document: EditorState["document"]) => {
    if (canEdit) {
      dispatch({ type: "edit", document });
    }
  };

  const updatePage = (nextPage: DeckPage) => {
    editDocument(replacePage(state.document, current, nextPage));
  };

  const movePage = (from: number, to: number) => {
    const selectedId = pages[current]?.id;
    const document = reorderPage(state.document, from, to);
    editDocument(document);
    const selectedIndex = document.pages.findIndex((candidate) => candidate.id === selectedId);
    if (selectedIndex >= 0) {
      setCurrent(selectedIndex);
    }
  };

  const copyPage = (index: number) => {
    const document = duplicatePage(state.document, index);
    editDocument(document);
    if (document !== state.document) {
      setCurrent(index + 1);
    }
  };

  const removePage = (index: number) => {
    const document = deletePage(state.document, index);
    editDocument(document);
    if (document !== state.document) {
      setCurrent(Math.min(index, document.pages.length - 1));
    }
  };

  const resolveConflict = async (keepLocal: boolean) => {
    try {
      const latest = await getDeckDetail(initialDetail.deck.id);
      setResources({ themes: latest.themes, assets: latest.assets });
      if (keepLocal) {
        dispatch({ type: "keep-local", revision: latest.deck.currentRevision });
      } else {
        dispatch({
          type: "load-server",
          document: latest.revision.document,
          revision: latest.deck.currentRevision,
          themeId: latest.deck.themeId,
        });
        setCurrent((index) => Math.min(index, latest.revision.document.pages.length - 1));
      }
    } catch (conflictError) {
      dispatch({
        type: "save-error",
        sequence: state.sequence,
        message:
          conflictError instanceof Error
            ? conflictError.message
            : "The latest revision could not be loaded",
      });
    }
  };

  return (
    <div className="deck-editor-root" data-access={access}>
      <header className="editor-toolbar">
        <div className="editor-toolbar-start">
          <Link href="/decks" aria-label="Back to decks">
            <ArrowLeft aria-hidden="true" />
          </Link>
          <div>
            <strong>{initialDetail.deck.title}</strong>
            <span>{access === "viewer" ? "View only" : "Structured editor"}</span>
          </div>
        </div>
        <div className="editor-toolbar-center">
          <span>{saveStatusLabel(state)}</span>
          {canEdit ? (
            <>
              <button
                type="button"
                onClick={() => dispatch({ type: "undo" })}
                disabled={state.past.length === 0}
                aria-label="Undo"
              >
                <Undo2 aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: "redo" })}
                disabled={state.future.length === 0}
                aria-label="Redo"
              >
                <Redo2 aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void saveSnapshot(state)}
                disabled={state.saveStatus !== "dirty"}
                aria-label="Save now"
              >
                <Save aria-hidden="true" />
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setOverviewOpen(true)}
            aria-label="Open slide overview"
          >
            <Grid2X2 aria-hidden="true" />
          </button>
        </div>
        <div className="editor-toolbar-actions">
          <button
            className="editor-mobile-properties-button"
            type="button"
            aria-controls="slide-properties-panel"
            aria-expanded={mobilePanelOpen}
            onClick={() => setMobilePanelOpen((open) => !open)}
          >
            <PanelRight aria-hidden="true" />
            <span>{canEdit ? "Edit slide" : "Slide details"}</span>
          </button>
          {canEdit ? (
            <label className="editor-theme-select">
              <span>Theme</span>
              <select
                aria-label="Deck theme"
                value={state.themeId ?? ""}
                onChange={(event) =>
                  dispatch({ type: "set-theme", themeId: event.target.value || null })
                }
              >
                <option value="">Default</option>
                {resources.themes.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <SharingDialog
            deckId={initialDetail.deck.id}
            access={access}
            visibility={initialDetail.deck.visibility}
            onAccessChange={setAccess}
          />
          <ExportMenu
            deckId={initialDetail.deck.id}
            title={initialDetail.deck.title}
            document={state.document}
            theme={selectedTheme}
            assets={resources.assets}
            disabledReason={exportDisabledReason(state)}
          />
          <Link
            className="editor-present-link"
            href={`/decks/${encodeURIComponent(initialDetail.deck.id)}/present`}
          >
            <Presentation aria-hidden="true" />
            Present
          </Link>
        </div>
      </header>

      {state.saveStatus === "error" ? (
        <div className="editor-save-alert" role="alert">
          <span>{state.saveError}</span>
          {canEdit ? (
            <button
              type="button"
              onClick={() => void saveSnapshot({ ...state, saveStatus: "dirty" })}
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {state.saveStatus === "conflict" ? (
        <div className="editor-conflict-alert" role="alert">
          <div>
            <strong>This deck changed elsewhere.</strong>
            <span>
              Your copy is based on revision {state.revision}; the server is on revision{" "}
              {state.conflictRevision}.
            </span>
          </div>
          <button type="button" onClick={() => void resolveConflict(false)}>
            Load server version
          </button>
          <button type="button" onClick={() => void resolveConflict(true)}>
            Keep my changes
          </button>
        </div>
      ) : null}

      <div className="editor-workspace">
        <ThumbnailRail
          pages={pages}
          current={current}
          tokens={tokens}
          assets={renderAssets}
          onSelect={goTo}
          onOverview={() => setOverviewOpen(true)}
          onMove={canEdit ? movePage : undefined}
          onDuplicate={canEdit ? copyPage : undefined}
          onDelete={canEdit ? removePage : undefined}
        />
        <main className="editor-slide-viewport" ref={viewportRef}>
          <SlideCanvas>
            <StructuredSlide
              page={page}
              tokens={tokens}
              assets={renderAssets}
              pageNumber={current + 1}
              pageCount={pages.length}
            />
          </SlideCanvas>
          <nav className="editor-arrow-navigation" aria-label="Slide navigation">
            <button
              type="button"
              disabled={current === 0}
              onClick={() => goTo(current - 1)}
              aria-label="Previous slide"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <span>
              {current + 1} / {pages.length}
            </span>
            <button
              type="button"
              disabled={current === pages.length - 1}
              onClick={() => goTo(current + 1)}
              aria-label="Next slide"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </nav>
        </main>
        <PropertyPanel
          page={page}
          pageNumber={current + 1}
          pageCount={pages.length}
          canEdit={canEdit}
          mobileOpen={mobilePanelOpen}
          assets={resources.assets}
          onChange={updatePage}
          onDuplicate={canEdit ? () => copyPage(current) : undefined}
          onDelete={canEdit ? () => removePage(current) : undefined}
          onMobileClose={() => setMobilePanelOpen(false)}
        />
      </div>
      <OverviewGrid
        pages={pages}
        current={current}
        open={overviewOpen}
        tokens={tokens}
        assets={renderAssets}
        variant="editor"
        onSelect={goTo}
        onClose={() => setOverviewOpen(false)}
      />
    </div>
  );
}
