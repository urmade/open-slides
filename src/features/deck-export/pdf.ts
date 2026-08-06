// Print flow is adapted from open-slide's MIT-licensed browser exporter.
// Copyright (c) 2026 Yiwei Ho. See ./OPEN-SLIDE-NOTICE.md.

import { mountSlideModule } from "./mount";
import { sleep, waitUntilExportReady } from "./print-ready";
import type { BrowserExportOptions, BrowserExportResult, TrustedSlideModule } from "./types";

const PRINT_ROOT_ID = "deck-export-print-root";
const PRINT_STYLE_ID = "deck-export-print-style";

const PRINT_STYLES = `
@page { size: 1920px 1080px; margin: 0; }
@media screen {
  #${PRINT_ROOT_ID} {
    position: fixed !important;
    left: -99999px !important;
    top: 0 !important;
    pointer-events: none !important;
  }
}
@media print {
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
  }
  body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }
  #${PRINT_ROOT_ID} {
    position: static !important;
    left: 0 !important;
    top: 0 !important;
    display: block !important;
    pointer-events: auto !important;
    background: #fff !important;
  }
  #${PRINT_ROOT_ID} .deck-export-print-frame {
    width: 1920px !important;
    height: 1080px !important;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  #${PRINT_ROOT_ID} .deck-export-print-frame:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  #${PRINT_ROOT_ID} .deck-export-print-supersample {
    width: 1920px !important;
    height: 1080px !important;
    zoom: 2;
    transform: scale(0.5);
    transform-origin: top left;
  }
  #${PRINT_ROOT_ID} *,
  #${PRINT_ROOT_ID} *::before,
  #${PRINT_ROOT_ID} *::after {
    box-shadow: none !important;
  }
}
`;

export function isSafari(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return (
    /Safari/.test(navigator.userAgent) &&
    !/Chrome|Chromium|Edg|OPR|Firefox/.test(navigator.userAgent)
  );
}

export async function exportPdf(
  slide: TrustedSlideModule,
  options: BrowserExportOptions,
): Promise<BrowserExportResult> {
  if (typeof window.print !== "function") {
    throw new Error("This browser does not provide a print dialog.");
  }
  const total = slide.pages.length;
  const style = document.createElement("style");
  style.id = PRINT_STYLE_ID;
  style.textContent = PRINT_STYLES;
  document.head.appendChild(style);

  const mounted = mountSlideModule(slide, {
    containerId: PRINT_ROOT_ID,
    frameClassName: "deck-export-print-frame",
    innerClassName: "deck-export-print-supersample",
  });
  const previousTitle = document.title;
  document.title = options.filename.replace(/\.pdf$/i, "");
  options.onProgress?.({
    format: "pdf",
    phase: "preparing",
    current: 0,
    total,
    percent: 0,
  });

  try {
    await waitUntilExportReady(mounted.container, mounted.frames, {
      onSettled: (current) =>
        options.onProgress?.({
          format: "pdf",
          phase: "processing",
          current,
          total,
          percent: total === 0 ? 0 : Math.min(95, (current / total) * 95),
        }),
    });
    neutralizeGradientBackgrounds(mounted.container);
    await sleep(100);
    options.onProgress?.({
      format: "pdf",
      phase: "printing",
      current: total,
      total,
      percent: 99,
    });
    const printDone = waitForAfterPrint();
    window.print();
    await printDone;
    options.onProgress?.({
      format: "pdf",
      phase: "done",
      current: total,
      total,
      percent: 100,
    });
    return { filename: options.filename, fallbackCount: 0 };
  } finally {
    document.title = previousTitle;
    mounted.dispose();
    style.remove();
  }
}

function neutralizeGradientBackgrounds(root: HTMLElement): void {
  for (const element of root.querySelectorAll<HTMLElement>("*")) {
    const backgroundImage = getComputedStyle(element).backgroundImage;
    if (backgroundImage?.includes("gradient(") && !backgroundImage.includes("url(")) {
      element.style.backgroundImage = "none";
    }
  }
}

function waitForAfterPrint(timeoutMs = 60_000): Promise<void> {
  return new Promise((resolve) => {
    const cleanup = () => {
      window.removeEventListener("afterprint", onAfterPrint);
      clearTimeout(timer);
      resolve();
    };
    const onAfterPrint = () => cleanup();
    const timer = setTimeout(cleanup, timeoutMs);
    window.addEventListener("afterprint", onAfterPrint, { once: true });
  });
}
