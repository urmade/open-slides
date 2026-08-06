"use client";

import { ArrowDown, ArrowUp, Copy, Grid2X2, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

import type { DeckPage } from "@/domain/deck-document";
import type { DesignSystemTokens } from "@/domain/design-system";
import type { RenderAsset } from "@/features/deck-editor/rendering";

import { SlideCanvas } from "./slide-canvas";
import { StructuredSlide } from "./structured-slide";

type ThumbnailRailProps = {
  pages: DeckPage[];
  current: number;
  tokens?: DesignSystemTokens | null;
  assets?: RenderAsset[];
  onSelect: (index: number) => void;
  onOverview: () => void;
  onMove?: (from: number, to: number) => void;
  onDuplicate?: (index: number) => void;
  onDelete?: (index: number) => void;
};

export function ThumbnailRail({
  pages,
  current,
  tokens,
  assets = [],
  onSelect,
  onOverview,
  onMove,
  onDuplicate,
  onDelete,
}: ThumbnailRailProps) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  // The selected button owns the ref, so selection changes must trigger a new scroll.
  // biome-ignore lint/correctness/useExhaustiveDependencies: current swaps the selected ref target
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const hasActions = Boolean(onMove || onDuplicate || onDelete);

  return (
    <aside className="editor-thumbnail-rail" aria-label="Slide thumbnails">
      <header>
        <div>
          <span>Pages</span>
          <strong>{String(pages.length).padStart(2, "0")}</strong>
        </div>
        <button type="button" onClick={onOverview} aria-label="Open slide overview">
          <Grid2X2 aria-hidden="true" />
        </button>
      </header>
      <div className="editor-thumbnail-list">
        {pages.map((page, index) => {
          const selected = index === current;
          return (
            <div className={`editor-thumbnail-item ${selected ? "is-selected" : ""}`} key={page.id}>
              <button
                type="button"
                className="editor-thumbnail-select"
                ref={selected ? selectedRef : undefined}
                onClick={() => onSelect(index)}
                aria-current={selected ? "page" : undefined}
                aria-label={`Go to slide ${index + 1}`}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div className="editor-thumbnail-preview">
                  <SlideCanvas scale={184 / 1920} flat>
                    <StructuredSlide
                      page={page}
                      tokens={tokens}
                      assets={assets}
                      pageNumber={index + 1}
                      pageCount={pages.length}
                    />
                  </SlideCanvas>
                </div>
              </button>
              {hasActions ? (
                <fieldset className="editor-thumbnail-actions">
                  <legend className="sr-only">Slide {index + 1} actions</legend>
                  {onMove ? (
                    <>
                      <button
                        type="button"
                        aria-label={`Move slide ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => onMove(index, index - 1)}
                      >
                        <ArrowUp aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move slide ${index + 1} down`}
                        disabled={index === pages.length - 1}
                        onClick={() => onMove(index, index + 1)}
                      >
                        <ArrowDown aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                  {onDuplicate ? (
                    <button
                      type="button"
                      aria-label={`Duplicate slide ${index + 1}`}
                      onClick={() => onDuplicate(index)}
                    >
                      <Copy aria-hidden="true" />
                    </button>
                  ) : null}
                  {onDelete ? (
                    <button
                      type="button"
                      aria-label={`Delete slide ${index + 1}`}
                      disabled={pages.length <= 1}
                      onClick={() => onDelete(index)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  ) : null}
                </fieldset>
              ) : null}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
