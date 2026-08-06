"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { DeckPage } from "@/domain/deck-document";
import type { DesignSystemTokens } from "@/domain/design-system";
import type { RenderAsset } from "@/features/deck-editor/rendering";

import { SlideCanvas } from "./slide-canvas";
import { StructuredSlide } from "./structured-slide";

type OverviewGridProps = {
  pages: DeckPage[];
  current: number;
  open: boolean;
  tokens?: DesignSystemTokens | null;
  assets?: RenderAsset[];
  variant?: "editor" | "present";
  onClose: () => void;
  onSelect: (index: number) => void;
};

export function OverviewGrid({
  pages,
  current,
  open,
  tokens,
  assets = [],
  variant = "editor",
  onClose,
  onSelect,
}: OverviewGridProps) {
  const [focused, setFocused] = useState(current);
  const gridRef = useRef<HTMLDivElement>(null);
  const focusedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      setFocused(current);
    }
  }, [current, open]);

  // The focused index swaps which thumbnail owns focusedRef.
  // biome-ignore lint/correctness/useExhaustiveDependencies: focused changes the ref target
  useEffect(() => {
    if (!open) {
      return;
    }
    focusedRef.current?.focus();
    focusedRef.current?.scrollIntoView({ block: "nearest" });
  }, [focused, open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      const width = gridRef.current?.clientWidth ?? 1200;
      const columns = Math.max(1, Math.floor(width / 314));
      let next = focused;
      if (event.key === "ArrowRight") next = Math.min(pages.length - 1, focused + 1);
      else if (event.key === "ArrowLeft") next = Math.max(0, focused - 1);
      else if (event.key === "ArrowDown") next = Math.min(pages.length - 1, focused + columns);
      else if (event.key === "ArrowUp") next = Math.max(0, focused - columns);
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = pages.length - 1;
      else if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      } else if (event.key === "Enter") {
        event.preventDefault();
        onSelect(focused);
        onClose();
        return;
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setFocused(next);
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [focused, onClose, onSelect, open, pages.length]);

  if (!open) {
    return null;
  }

  return (
    <div
      className={`deck-overview deck-overview-${variant}`}
      role="dialog"
      aria-modal="true"
      aria-label="Slide overview"
    >
      <header>
        <div>
          <span>Overview</span>
          <strong>
            {String(focused + 1).padStart(2, "0")} / {String(pages.length).padStart(2, "0")}
          </strong>
        </div>
        <button type="button" onClick={onClose} aria-label="Close slide overview">
          <X aria-hidden="true" />
        </button>
      </header>
      <div className="deck-overview-scroll" ref={gridRef}>
        <div className="deck-overview-grid">
          {pages.map((page, index) => (
            <button
              type="button"
              key={page.id}
              ref={focused === index ? focusedRef : undefined}
              className={`${focused === index ? "is-focused" : ""} ${
                current === index ? "is-current" : ""
              }`}
              aria-current={current === index ? "page" : undefined}
              aria-label={`Go to slide ${index + 1}`}
              onFocus={() => setFocused(index)}
              onMouseEnter={() => setFocused(index)}
              onClick={() => {
                onSelect(index);
                onClose();
              }}
            >
              <div className="deck-overview-preview">
                <SlideCanvas scale={288 / 1920} flat>
                  <StructuredSlide
                    page={page}
                    tokens={tokens}
                    assets={assets}
                    pageNumber={index + 1}
                    pageCount={pages.length}
                  />
                </SlideCanvas>
              </div>
              <span>{String(index + 1).padStart(2, "0")}</span>
              {current === index ? <strong>Now</strong> : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
