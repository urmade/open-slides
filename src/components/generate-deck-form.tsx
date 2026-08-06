"use client";

import { ArrowLeft, Image, LoaderCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import type { Asset, GenerationJob, Theme } from "@/domain/entities";
import type {
  ApiDataPayload,
  ApiErrorPayload,
  WorkspaceOrganization,
} from "@/features/decks/types";

type GenerateDeckFormProps = {
  themes: Theme[];
  assets: Asset[];
  organizations: WorkspaceOrganization[];
};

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

async function readJob(response: Response): Promise<GenerationJob> {
  const payload = (await response.json().catch(() => null)) as
    | ApiDataPayload<GenerationJob>
    | ApiErrorPayload
    | null;
  if (!response.ok || !payload || !("data" in payload)) {
    throw new Error(
      isApiError(payload) ? payload.error.message : "The generation request could not be completed",
    );
  }
  return payload.data;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function waitForJob(initialJob: GenerationJob): Promise<GenerationJob> {
  let job = initialJob;
  for (
    let attempt = 0;
    attempt < 60 && (job.status === "queued" || job.status === "running");
    attempt += 1
  ) {
    await wait(500);
    job = await readJob(
      await fetch(`/api/generation/jobs/${encodeURIComponent(job.id)}`, {
        headers: { Accept: "application/json" },
      }),
    );
  }
  return job;
}

function jobProgress(status: GenerationJob["status"] | "submitting" | null): number {
  switch (status) {
    case "submitting":
      return 15;
    case "queued":
      return 32;
    case "running":
      return 68;
    case "succeeded":
      return 100;
    case "failed":
    case null:
      return 0;
  }
}

export function GenerateDeckForm({ themes, assets, organizations }: GenerateDeckFormProps) {
  const router = useRouter();
  const defaultTheme = themes.find((theme) => theme.isDefault) ?? themes[0];
  const [title, setTitle] = useState("A clear point of view");
  const [prompt, setPrompt] = useState("");
  const [themeId, setThemeId] = useState(defaultTheme?.id ?? "");
  const [pageCount, setPageCount] = useState(6);
  const [coverAssetId, setCoverAssetId] = useState("");
  const [visibility, setVisibility] = useState<"private" | "organization">("private");
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "");
  const [status, setStatus] = useState<GenerationJob["status"] | "submitting" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scopedThemes =
    visibility === "organization"
      ? themes.filter(
          (theme) => theme.organizationId === null || theme.organizationId === organizationId,
        )
      : themes;
  const scopedAssets =
    visibility === "organization"
      ? assets.filter(
          (asset) =>
            (asset.ownerId === null && asset.organizationId === null) ||
            asset.organizationId === organizationId,
        )
      : assets;
  const selectedTheme = scopedThemes.find((theme) => theme.id === themeId);
  const selectedAsset = scopedAssets.find((asset) => asset.id === coverAssetId);
  const busy = status === "submitting" || status === "queued" || status === "running";

  const selectOrganizationScope = (nextOrganizationId: string) => {
    const nextThemes = themes.filter(
      (theme) => theme.organizationId === null || theme.organizationId === nextOrganizationId,
    );
    const nextAssets = assets.filter(
      (asset) =>
        (asset.ownerId === null && asset.organizationId === null) ||
        asset.organizationId === nextOrganizationId,
    );
    setOrganizationId(nextOrganizationId);
    if (!nextThemes.some((theme) => theme.id === themeId)) {
      setThemeId((nextThemes.find((theme) => theme.isDefault) ?? nextThemes[0])?.id ?? "");
    }
    if (!nextAssets.some((asset) => asset.id === coverAssetId)) {
      setCoverAssetId("");
    }
  };

  const generate = async () => {
    setStatus("submitting");
    setError(null);

    try {
      const initialJob = await readJob(
        await fetch("/api/generation/jobs", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title,
            prompt,
            themeId,
            pageCount,
            idempotencyKey: crypto.randomUUID(),
            coverAssetId: coverAssetId || null,
            visibility,
            organizationId: visibility === "organization" ? organizationId : null,
          }),
        }),
      );
      setStatus(initialJob.status);
      const completedJob = await waitForJob(initialJob);
      setStatus(completedJob.status);
      if (completedJob.status === "succeeded" && completedJob.deckId) {
        router.push(`/decks/${encodeURIComponent(completedJob.deckId)}`);
        return;
      }
      throw new Error(completedJob.error ?? "Generation did not finish successfully");
    } catch (generationError) {
      setStatus("failed");
      setError(
        generationError instanceof Error
          ? generationError.message
          : "The deck could not be generated",
      );
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void generate();
  };

  return (
    <div className="workspace-page generation-page">
      <header className="generation-header">
        <Link href="/decks" className="generation-back-link">
          <ArrowLeft aria-hidden="true" />
          Deck library
        </Link>
        <p className="folio-label accent-folio">New · Generated presentation</p>
        <h1>Turn a brief into an editable first draft.</h1>
        <p className="generation-description">
          Shape the intent, choose the visual system, and let the local structured generator build
          the narrative.
        </p>
      </header>

      <form className="generation-layout" onSubmit={handleSubmit}>
        <div className="generation-fields">
          <section className="generation-section">
            <div className="generation-section-heading">
              <span>01</span>
              <div>
                <h2>Frame the story</h2>
                <p>Give the generator a strong title and enough source material to organize.</p>
              </div>
            </div>
            <label className="generation-field">
              <span>Deck title</span>
              <input
                required
                maxLength={500}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="generation-field">
              <span>Prompt or brief</span>
              <textarea
                required
                rows={9}
                maxLength={100_000}
                placeholder="Paste the argument, meeting notes, product brief, or source narrative. Paragraphs become sections and content groups; explicit quotes become quote slides."
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
              <small>{prompt.length.toLocaleString()} characters</small>
            </label>
          </section>

          <section className="generation-section">
            <div className="generation-section-heading">
              <span>02</span>
              <div>
                <h2>Choose the visual system</h2>
                <p>Every generated slide remains structured and editable.</p>
              </div>
            </div>
            <fieldset className="generation-theme-options">
              <legend>Theme</legend>
              {scopedThemes.map((theme) => (
                <label key={theme.id}>
                  <input
                    type="radio"
                    name="theme"
                    value={theme.id}
                    checked={themeId === theme.id}
                    onChange={() => setThemeId(theme.id)}
                  />
                  <span
                    className="generation-theme-swatch"
                    style={{
                      color: theme.tokens.palette.text,
                      background: theme.tokens.palette.bg,
                      borderColor: theme.tokens.palette.accent,
                      fontFamily: theme.tokens.fonts.display,
                    }}
                  >
                    Aa
                  </span>
                  <span>
                    <strong>{theme.name}</strong>
                    <small>{theme.description}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          </section>

          <section className="generation-section generation-options-section">
            <div className="generation-section-heading">
              <span>03</span>
              <div>
                <h2>Set the format</h2>
                <p>Control the length, cover art, and audience boundary.</p>
              </div>
            </div>
            <label className="generation-field generation-range-field">
              <span>
                Page count <strong>{pageCount}</strong>
              </span>
              <input
                type="range"
                min={3}
                max={12}
                value={pageCount}
                onChange={(event) => setPageCount(Number(event.target.value))}
              />
              <small>Cover and closing slides are included.</small>
            </label>
            <label className="generation-field">
              <span>Optional cover artwork</span>
              <select
                value={coverAssetId}
                onChange={(event) => setCoverAssetId(event.target.value)}
              >
                <option value="">No cover artwork</option>
                {scopedAssets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.fileName}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="generation-visibility">
              <legend>Visibility</legend>
              <label>
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === "private"}
                  onChange={() => setVisibility("private")}
                />
                <span>
                  <strong>Private</strong>
                  <small>Only you and invited collaborators.</small>
                </span>
              </label>
              {organizations.length > 0 ? (
                <label>
                  <input
                    type="radio"
                    name="visibility"
                    checked={visibility === "organization"}
                    onChange={() => {
                      setVisibility("organization");
                      selectOrganizationScope(organizationId);
                    }}
                  />
                  <span>
                    <strong>Organization</strong>
                    <small>Visible to workspace members.</small>
                  </span>
                </label>
              ) : null}
            </fieldset>
            {visibility === "organization" ? (
              <label className="generation-field">
                <span>Organization</span>
                <select
                  required
                  value={organizationId}
                  onChange={(event) => selectOrganizationScope(event.target.value)}
                >
                  {organizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>
                      {organization.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </section>
        </div>

        <aside className="generation-summary">
          <div className="generation-summary-preview">
            {selectedAsset ? (
              // biome-ignore lint/performance/noImgElement: library assets can be local SVGs or arbitrary uploads
              <img src={selectedAsset.storageKey} alt="" />
            ) : (
              <span className="generation-preview-orbit" aria-hidden="true" />
            )}
            <div>
              <span>{selectedTheme?.name ?? "Default theme"}</span>
              <strong>{title || "Untitled deck"}</strong>
              <small>{pageCount} structured pages</small>
            </div>
          </div>
          <div className="generation-summary-copy">
            <span className="folio-label">Generation brief</span>
            <dl>
              <div>
                <dt>Theme</dt>
                <dd>{selectedTheme?.name ?? "Default"}</dd>
              </div>
              <div>
                <dt>Cover</dt>
                <dd>{selectedAsset?.fileName ?? "No artwork"}</dd>
              </div>
              <div>
                <dt>Access</dt>
                <dd>{visibility === "private" ? "Private" : "Organization"}</dd>
              </div>
            </dl>
          </div>

          {status ? (
            <div className={`generation-progress generation-progress-${status}`} aria-live="polite">
              {busy ? <LoaderCircle aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              <div>
                <strong>
                  {status === "submitting"
                    ? "Queuing generation"
                    : status === "queued"
                      ? "Waiting to start"
                      : status === "running"
                        ? "Building the narrative"
                        : status === "succeeded"
                          ? "Deck ready"
                          : "Generation stopped"}
                </strong>
                <progress max={100} value={jobProgress(status)} />
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="generation-error" role="alert">
              <strong>We could not generate this draft.</strong>
              <p>{error}</p>
              <button type="button" onClick={() => void generate()} disabled={busy}>
                Retry with a new job
              </button>
            </div>
          ) : null}

          <button
            className="primary-button generation-submit"
            type="submit"
            disabled={busy || !title.trim() || !prompt.trim() || !themeId}
          >
            {busy ? (
              <LoaderCircle className="generation-spinner" aria-hidden="true" />
            ) : (
              <Sparkles aria-hidden="true" />
            )}
            {busy ? "Generating…" : "Generate deck"}
          </button>
          <p className="generation-footnote">
            <Image aria-hidden="true" />
            Local deterministic generation · editable content · revision one
          </p>
        </aside>
      </form>
    </div>
  );
}
