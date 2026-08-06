"use client";

import {
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  LoaderCircle,
  Maximize,
  Minimize,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { getDeckDetail } from "@/features/deck-editor/deck-client";
import { toRenderAssets } from "@/features/deck-editor/rendering";
import type { DeckDetail } from "@/features/decks/types";

import { OverviewGrid } from "./overview-grid";
import { SlideCanvas } from "./slide-canvas";
import { StructuredSlide } from "./structured-slide";

export function DeckPlayer({ deckId }: { deckId: string }) {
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
      <main className="player-load-state" role="alert">
        <span>Presentation unavailable</span>
        <h1>{error}</h1>
        <Link href="/decks">Back to decks</Link>
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="player-load-state" aria-label="Loading presentation">
        <LoaderCircle className="editor-loader" aria-hidden="true" />
        <span>Preparing presentation</span>
      </main>
    );
  }

  return <DeckPlayerWorkspace detail={detail} />;
}

export function DeckPlayerWorkspace({ detail }: { detail: DeckDetail }) {
  const [current, setCurrent] = useState(0);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const wheelDeadlineRef = useRef(0);
  const pages = detail.revision.document.pages;
  const tokens = detail.theme?.tokens ?? null;
  const assets = toRenderAssets(detail.assets);

  const goTo = useCallback(
    (index: number) => {
      setCurrent(Math.max(0, Math.min(pages.length - 1, index)));
    },
    [pages.length],
  );

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen?.();
    } else {
      await rootRef.current?.requestFullscreen?.();
    }
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setFullscreen(document.fullscreenElement === rootRef.current);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (overviewOpen) {
        return;
      }
      const next =
        event.key === "ArrowRight" ||
        event.key === "ArrowDown" ||
        event.key === "PageDown" ||
        event.key === " ";
      const previous =
        event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp";
      if (next) {
        event.preventDefault();
        goTo(current + 1);
      } else if (previous) {
        event.preventDefault();
        goTo(current - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goTo(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goTo(pages.length - 1);
      } else if (!event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key.toLowerCase() === "o") {
          event.preventDefault();
          setOverviewOpen(true);
        } else if (event.key.toLowerCase() === "f") {
          event.preventDefault();
          void toggleFullscreen();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [current, goTo, overviewOpen, pages.length, toggleFullscreen]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const handleWheel = (event: WheelEvent) => {
      if (overviewOpen || Math.abs(event.deltaY) < 18 || Date.now() < wheelDeadlineRef.current) {
        return;
      }
      event.preventDefault();
      wheelDeadlineRef.current = Date.now() + 420;
      goTo(current + (event.deltaY > 0 ? 1 : -1));
    };
    root.addEventListener("wheel", handleWheel, { passive: false });
    return () => root.removeEventListener("wheel", handleWheel);
  }, [current, goTo, overviewOpen]);

  return (
    <div
      className="deck-player-root"
      ref={rootRef}
      style={{ background: tokens?.palette.bg ?? undefined }}
    >
      <SlideCanvas flat className="deck-player-canvas">
        <div className="deck-player-transition" key={pages[current].id}>
          <StructuredSlide
            page={pages[current]}
            tokens={tokens}
            assets={assets}
            pageNumber={current + 1}
            pageCount={pages.length}
          />
        </div>
      </SlideCanvas>

      <header className="deck-player-toolbar">
        <Link href={`/decks/${encodeURIComponent(detail.deck.id)}`} aria-label="Exit presentation">
          <X aria-hidden="true" />
          <span>Exit</span>
        </Link>
        <strong>{detail.deck.title}</strong>
        <div>
          <button type="button" onClick={() => setOverviewOpen(true)}>
            <Grid2X2 aria-hidden="true" />
            <span>Overview</span>
          </button>
          <button type="button" onClick={() => void toggleFullscreen()}>
            {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
            <span>{fullscreen ? "Windowed" : "Fullscreen"}</span>
          </button>
        </div>
      </header>

      <footer className="deck-player-controls">
        <button
          type="button"
          disabled={current === 0}
          onClick={() => goTo(current - 1)}
          aria-label="Previous slide"
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <span>
          {String(current + 1).padStart(2, "0")} / {String(pages.length).padStart(2, "0")}
        </span>
        <button
          type="button"
          disabled={current === pages.length - 1}
          onClick={() => goTo(current + 1)}
          aria-label="Next slide"
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </footer>
      <div className="deck-player-progress" aria-hidden="true">
        <span style={{ width: `${((current + 1) / pages.length) * 100}%` }} />
      </div>

      <OverviewGrid
        pages={pages}
        current={current}
        open={overviewOpen}
        tokens={tokens}
        assets={assets}
        variant="present"
        onSelect={goTo}
        onClose={() => setOverviewOpen(false)}
      />
    </div>
  );
}
