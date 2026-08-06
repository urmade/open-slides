"use client";

import { ArrowUpRight, Copy, Plus, Search, ShieldCheck, Sparkles, Trash2, X } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { SlideCanvas } from "@/components/deck-editor/slide-canvas";
import { StructuredSlide } from "@/components/deck-editor/structured-slide";
import { type DeckFilter, type DeckSort, filterAndSortDecks } from "@/features/decks/deck-list";
import type {
  ApiDataPayload,
  ApiErrorPayload,
  DeckPreview,
  DeckSummary,
  WorkspaceOrganization,
} from "@/features/decks/types";

type DeckDashboardProps = {
  initialDecks: DeckSummary[];
  organizations: WorkspaceOrganization[];
  userId: string;
  previews?: Record<string, DeckPreview>;
};

type DialogState =
  | { type: "create" }
  | { type: "duplicate"; deck: DeckSummary }
  | { type: "rename"; deck: DeckSummary }
  | { type: "delete"; deck: DeckSummary };

type DialogSubmission = {
  title?: string;
  visibility?: "private" | "organization";
  organizationId?: string | null;
};

const dateFormatter = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const accessLabels = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "View only",
} as const;

function formatDate(value: string): string {
  return dateFormatter.format(new Date(value));
}

function isApiError(value: unknown): value is ApiErrorPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error &&
    typeof value.error.message === "string"
  );
}

async function apiRequest<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  const payload = (await response.json().catch(() => null)) as
    | ApiDataPayload<T>
    | ApiErrorPayload
    | null;

  if (!response.ok) {
    throw new Error(
      isApiError(payload) ? payload.error.message : "The request could not be completed",
    );
  }
  if (!payload || !("data" in payload)) {
    throw new Error("The server returned an unexpected response");
  }
  return payload.data;
}

function DeckThumbnail({ deck, preview }: { deck: DeckSummary; preview?: DeckPreview }) {
  if (preview) {
    return (
      <div className="deck-thumbnail deck-thumbnail-rendered" role="img" aria-label="First slide">
        <SlideCanvas flat>
          <StructuredSlide
            page={preview.page}
            tokens={preview.tokens}
            assets={preview.assets}
            pageNumber={1}
          />
        </SlideCanvas>
      </div>
    );
  }
  return (
    <div className="deck-thumbnail" role="img" aria-label="Thumbnail placeholder">
      <div className="thumbnail-folio">
        <span>GROK / {String(deck.currentRevision).padStart(2, "0")}</span>
        <span>01</span>
      </div>
      <div className="thumbnail-layout">
        <span className="thumbnail-rule" />
        <strong>{deck.title}</strong>
        <span className="thumbnail-copy">A clear point of view, ready to take shape.</span>
      </div>
      <div className="thumbnail-accent" />
    </div>
  );
}

function DeckCard({
  deck,
  preview,
  onAction,
}: {
  deck: DeckSummary;
  preview?: DeckPreview;
  onAction: (dialog: DialogState) => void;
}) {
  const canEdit = deck.access === "owner" || deck.access === "editor";
  const canDelete = deck.access === "owner";

  return (
    <article className="deck-card">
      <Link
        className="deck-thumbnail-link"
        href={`/decks/${encodeURIComponent(deck.id)}`}
        aria-label={`${canEdit ? "Edit" : "Open"} ${deck.title}`}
      >
        <DeckThumbnail deck={deck} preview={preview} />
      </Link>
      <div className="deck-card-body">
        <div className="deck-card-heading">
          <div>
            <span className={`access-badge access-${deck.access}`}>
              <ShieldCheck aria-hidden="true" size={13} />
              {accessLabels[deck.access]}
            </span>
            <h2>{deck.title}</h2>
          </div>
          <span className="revision-chip">R{deck.currentRevision}</span>
        </div>
        <p className="deck-description">
          {deck.description ?? "No description yet. Give this presentation a concise brief."}
        </p>
        <div className="deck-meta">
          <span>{deck.visibility === "organization" ? "Organization" : "Private"}</span>
          <span aria-hidden="true">•</span>
          <time dateTime={deck.updatedAt}>Updated {formatDate(deck.updatedAt)}</time>
        </div>
      </div>
      <div className="deck-card-actions">
        <Link href={`/decks/${encodeURIComponent(deck.id)}`}>
          <ArrowUpRight aria-hidden="true" size={15} />
          {canEdit ? "Edit" : "Open"}
        </Link>
        {canEdit ? (
          <>
            <button type="button" onClick={() => onAction({ type: "duplicate", deck })}>
              <Copy aria-hidden="true" size={15} />
              Duplicate
            </button>
            <button type="button" onClick={() => onAction({ type: "rename", deck })}>
              Rename
            </button>
          </>
        ) : null}
        {canDelete ? (
          <button
            className="danger-text-button"
            type="button"
            onClick={() => onAction({ type: "delete", deck })}
          >
            <Trash2 aria-hidden="true" size={15} />
            Delete
          </button>
        ) : null}
      </div>
    </article>
  );
}

function dialogCopy(dialog: DialogState) {
  if (dialog.type === "create") {
    return {
      eyebrow: "New presentation",
      title: "Create a blank deck",
      description: "Start with one editorial cover page and a clean revision history.",
      submit: "Create deck",
    };
  }
  if (dialog.type === "duplicate") {
    return {
      eyebrow: "Duplicate deck",
      title: "Make an independent copy",
      description: "The current content is copied with new page identifiers and revision one.",
      submit: "Duplicate deck",
    };
  }
  if (dialog.type === "rename") {
    return {
      eyebrow: "Rename deck",
      title: "Refine the working title",
      description: "Renaming creates a new immutable deck revision.",
      submit: "Save new title",
    };
  }
  return {
    eyebrow: "Delete deck",
    title: "Move this deck out of the library?",
    description: "The deck will be soft-deleted. Its revision history remains in storage.",
    submit: "Delete deck",
  };
}

function DeckActionDialog({
  dialog,
  organizations,
  onClose,
  onSubmit,
}: {
  dialog: DialogState;
  organizations: WorkspaceOrganization[];
  onClose: () => void;
  onSubmit: (submission: DialogSubmission) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [title, setTitle] = useState(
    dialog.type === "create"
      ? "Untitled deck"
      : dialog.type === "delete"
        ? ""
        : dialog.type === "duplicate"
          ? `${dialog.deck.title} (Copy)`
          : dialog.deck.title,
  );
  const [visibility, setVisibility] = useState<"private" | "organization">("private");
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = dialogCopy(dialog);

  useEffect(() => {
    const element = dialogRef.current;
    if (element && !element.open) {
      element.showModal();
    }
    return () => {
      if (element?.open) {
        element.close();
      }
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        title: dialog.type === "delete" ? undefined : title.trim(),
        visibility: dialog.type === "create" ? visibility : undefined,
        organizationId:
          dialog.type === "create" && visibility === "organization" ? organizationId : null,
      });
      onClose();
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "The request could not be completed",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      className="deck-dialog"
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting) {
          onClose();
        }
      }}
    >
      <form className="deck-dialog-panel" onSubmit={handleSubmit}>
        <div className="dialog-heading">
          <div>
            <p className="folio-label accent-folio">{copy.eyebrow}</p>
            <h2 id={titleId}>{copy.title}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close dialog"
            disabled={submitting}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <p className="dialog-description" id={descriptionId}>
          {copy.description}
        </p>

        {dialog.type !== "delete" ? (
          <label className="field-group">
            <span>Deck title</span>
            <input
              autoFocus
              maxLength={500}
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        ) : (
          <div className="delete-summary">
            <DeckThumbnail deck={dialog.deck} />
            <div>
              <strong>{dialog.deck.title}</strong>
              <span>Revision {dialog.deck.currentRevision}</span>
            </div>
          </div>
        )}

        {dialog.type === "create" ? (
          <fieldset className="access-fieldset">
            <legend>Access</legend>
            <label>
              <input
                checked={visibility === "private"}
                name="visibility"
                type="radio"
                value="private"
                onChange={() => setVisibility("private")}
              />
              <span>
                <strong>Private</strong>
                <small>Visible only to you and invited collaborators.</small>
              </span>
            </label>
            {organizations.length > 0 ? (
              <label>
                <input
                  checked={visibility === "organization"}
                  name="visibility"
                  type="radio"
                  value="organization"
                  onChange={() => setVisibility("organization")}
                />
                <span>
                  <strong>Organization</strong>
                  <small>Visible to members of the selected workspace.</small>
                </span>
              </label>
            ) : null}
            {visibility === "organization" ? (
              <label className="field-group compact-field">
                <span>Organization</span>
                <select
                  required
                  value={organizationId}
                  onChange={(event) => setOrganizationId(event.target.value)}
                >
                  {organizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>
                      {organization.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </fieldset>
        ) : null}

        {error ? (
          <p className="dialog-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="dialog-actions">
          <button
            className="secondary-button"
            type="button"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className={dialog.type === "delete" ? "danger-button" : "primary-button"}
            type="submit"
            disabled={submitting || (dialog.type !== "delete" && !title.trim())}
          >
            {submitting ? "Working…" : copy.submit}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function DeckDashboard({
  initialDecks,
  organizations,
  userId,
  previews = {},
}: DeckDashboardProps) {
  const [decks, setDecks] = useState(initialDecks);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DeckFilter>("all");
  const [sort, setSort] = useState<DeckSort>("updated");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const visibleDecks = filterAndSortDecks(decks, { query, filter, sort, userId });
  const controlsActive = query.trim() !== "" || filter !== "all" || sort !== "updated";

  const submitDialog = async (submission: DialogSubmission) => {
    if (!dialog) {
      return;
    }

    if (dialog.type === "create") {
      const created = await apiRequest<DeckSummary>("/api/decks", {
        method: "POST",
        body: JSON.stringify({
          title: submission.title,
          visibility: submission.visibility,
          organizationId: submission.organizationId,
        }),
      });
      setDecks((current) => [created, ...current]);
      setAnnouncement(`${created.title} was created`);
      return;
    }

    if (dialog.type === "duplicate") {
      const duplicated = await apiRequest<DeckSummary>(
        `/api/decks/${encodeURIComponent(dialog.deck.id)}/duplicate`,
        {
          method: "POST",
          body: JSON.stringify({ title: submission.title }),
        },
      );
      setDecks((current) => [duplicated, ...current]);
      setAnnouncement(`${duplicated.title} was created`);
      return;
    }

    if (dialog.type === "rename") {
      const renamed = await apiRequest<DeckSummary>(
        `/api/decks/${encodeURIComponent(dialog.deck.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            expectedRevision: dialog.deck.currentRevision,
            title: submission.title,
          }),
        },
      );
      setDecks((current) => current.map((deck) => (deck.id === renamed.id ? renamed : deck)));
      setAnnouncement(`Deck renamed to ${renamed.title}`);
      return;
    }

    await apiRequest(`/api/decks/${encodeURIComponent(dialog.deck.id)}`, {
      method: "DELETE",
      body: JSON.stringify({ expectedRevision: dialog.deck.currentRevision }),
    });
    setDecks((current) => current.filter((deck) => deck.id !== dialog.deck.id));
    setAnnouncement(`${dialog.deck.title} was deleted`);
  };

  return (
    <div className="workspace-page decks-page">
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      <header className="page-heading deck-page-heading">
        <div>
          <p className="folio-label accent-folio">01 · Deck library</p>
          <h1>Presentations with a point of view.</h1>
          <p>Find the work in motion, then shape what comes next.</p>
        </div>
        <div className="deck-primary-actions">
          <Link className="primary-button create-deck-button" href="/decks/new">
            <Sparkles aria-hidden="true" size={18} />
            Generate deck
          </Link>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setDialog({ type: "create" })}
          >
            <Plus aria-hidden="true" size={18} />
            Create blank
          </button>
        </div>
      </header>

      <section className="deck-controls" aria-label="Deck list controls">
        <label className="search-field">
          <span className="sr-only">Search decks</span>
          <Search aria-hidden="true" size={18} />
          <input
            type="search"
            placeholder="Search decks"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="select-field">
          <span>Show</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value as DeckFilter)}>
            <option value="all">All decks</option>
            <option value="mine">Owned by me</option>
            <option value="shared">Shared with me</option>
            <option value="organization">Organization</option>
            <option value="private">Private</option>
          </select>
        </label>
        <label className="select-field">
          <span>Sort</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as DeckSort)}>
            <option value="updated">Recently updated</option>
            <option value="created">Recently created</option>
            <option value="title">Title A–Z</option>
          </select>
        </label>
      </section>

      <div className="results-heading">
        <p>
          <strong>{visibleDecks.length}</strong> {visibleDecks.length === 1 ? "deck" : "decks"}
        </p>
        {controlsActive ? (
          <button
            className="clear-controls"
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
              setSort("updated");
            }}
          >
            <X aria-hidden="true" size={14} />
            Clear filters
          </button>
        ) : (
          <span className="results-rule" aria-hidden="true" />
        )}
      </div>

      {visibleDecks.length > 0 ? (
        <section className="deck-grid" aria-label="Accessible decks">
          {visibleDecks.map((deck) => (
            <DeckCard deck={deck} key={deck.id} preview={previews[deck.id]} onAction={setDialog} />
          ))}
        </section>
      ) : decks.length === 0 ? (
        <section className="empty-state">
          <span className="empty-state-mark" aria-hidden="true">
            <Plus />
          </span>
          <p className="folio-label">A blank folio</p>
          <h2>Your first deck starts with one clear idea.</h2>
          <p>Generate an editable first draft from a brief, or begin with one blank cover.</p>
          <div className="empty-state-actions">
            <Link className="primary-button" href="/decks/new">
              <Sparkles aria-hidden="true" size={18} />
              Generate deck
            </Link>
            <button
              className="secondary-button"
              type="button"
              onClick={() => setDialog({ type: "create" })}
            >
              <Plus aria-hidden="true" size={18} />
              Create blank
            </button>
          </div>
        </section>
      ) : (
        <section className="empty-state compact-empty-state">
          <span className="empty-state-mark" aria-hidden="true">
            <Search />
          </span>
          <p className="folio-label">No matching decks</p>
          <h2>Try a broader search.</h2>
          <p>No accessible decks match the current search and filter settings.</p>
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
              setSort("updated");
            }}
          >
            Clear filters
          </button>
        </section>
      )}

      <footer className="page-folio-footer">
        <span>Grok Slides workspace</span>
        <span>01 / Decks</span>
      </footer>

      {dialog ? (
        <DeckActionDialog
          dialog={dialog}
          key={`${dialog.type}-${"deck" in dialog ? dialog.deck.id : "new"}`}
          organizations={organizations}
          onClose={() => setDialog(null)}
          onSubmit={submitDialog}
        />
      ) : null}
    </div>
  );
}
