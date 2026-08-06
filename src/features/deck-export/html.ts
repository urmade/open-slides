// HTML packaging is adapted from open-slide's MIT-licensed browser exporter.
// Copyright (c) 2026 Yiwei Ho. See ./OPEN-SLIDE-NOTICE.md.

import { mountSlideModule } from "./mount";
import { waitUntilExportReady } from "./print-ready";
import { safeFilenameBase } from "./safe-filename";
import type { BrowserExportOptions, BrowserExportResult, TrustedSlideModule } from "./types";

type AssetEntry = {
  name: string;
  bytes: Uint8Array;
};

type CollectedCss = {
  text: string;
  urls: Set<string>;
  externalLinks: string;
};

export async function exportHtml(
  slide: TrustedSlideModule,
  options: BrowserExportOptions,
): Promise<BrowserExportResult> {
  const mounted = mountSlideModule(slide, { containerClassName: "deck-export-html-capture" });
  const total = slide.pages.length;
  options.onProgress?.({
    format: "html",
    phase: "preparing",
    current: 0,
    total,
    percent: 0,
  });

  try {
    await waitUntilExportReady(mounted.container, mounted.frames, {
      onSettled: (current) =>
        options.onProgress?.({
          format: "html",
          phase: "processing",
          current,
          total,
          percent: total === 0 ? 0 : (current / total) * 45,
        }),
    });

    const css = collectCss();
    const domUrls = collectDomAssetUrls(mounted.frames);
    const requestedUrls = new Set([...domUrls, ...css.urls]);
    const assets = await fetchSameOriginAssets(requestedUrls, (current, assetTotal) => {
      options.onProgress?.({
        format: "html",
        phase: "processing",
        current,
        total: assetTotal || total,
        percent: assetTotal === 0 ? 75 : 45 + (current / assetTotal) * 30,
      });
    });
    const pagesHtml = mounted.frames.map((frame) => serializeFrame(frame, assets));
    const html = buildHtml({
      title: slide.title,
      pagesHtml,
      bundledCss: rewriteCssUrls(css.text, assets),
      externalLinks: css.externalLinks,
    });
    const htmlBytes = new TextEncoder().encode(html);
    const base = safeFilenameBase(options.filename.replace(/\.html$/i, ""));

    options.onProgress?.({
      format: "html",
      phase: "generating",
      current: total,
      total,
      percent: 90,
    });
    let filename = `${base}.html`;
    if (assets.size === 0) {
      downloadBlob(new Blob([htmlBytes as BlobPart], { type: "text/html" }), filename);
    } else {
      const { zipSync } = await import("fflate");
      const zipTree: Record<string, Uint8Array | Record<string, Uint8Array>> = {
        [`${base}.html`]: htmlBytes,
        assets: {},
      };
      for (const entry of assets.values()) {
        (zipTree.assets as Record<string, Uint8Array>)[entry.name] = entry.bytes;
      }
      const zipped = zipSync(zipTree as Parameters<typeof zipSync>[0]);
      filename = `${base}.zip`;
      downloadBlob(new Blob([zipped as BlobPart], { type: "application/zip" }), filename);
    }
    options.onProgress?.({
      format: "html",
      phase: "done",
      current: total,
      total,
      percent: 100,
    });
    return { filename, fallbackCount: 0 };
  } finally {
    mounted.dispose();
  }
}

function collectDomAssetUrls(frames: HTMLElement[]): Set<string> {
  const urls = new Set<string>();
  for (const frame of frames) {
    for (const element of frame.querySelectorAll<HTMLElement>("*")) {
      for (const attribute of ["src", "poster"] as const) {
        const value = element.getAttribute(attribute);
        const absolute = value ? sameOriginAbsolute(value) : null;
        if (absolute) {
          urls.add(absolute);
        }
      }
      const srcset = element.getAttribute("srcset");
      if (srcset) {
        for (const candidate of srcset.split(",")) {
          const value = candidate.trim().split(/\s+/)[0];
          const absolute = value ? sameOriginAbsolute(value) : null;
          if (absolute) {
            urls.add(absolute);
          }
        }
      }
    }
  }
  return urls;
}

function collectCss(): CollectedCss {
  const chunks: string[] = [];
  const urls = new Set<string>();
  const externalLinks: string[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      if (sheet.href && !sameOriginAbsolute(sheet.href)) {
        externalLinks.push(`<link rel="stylesheet" href="${escapeAttribute(sheet.href)}">`);
      }
      continue;
    }
    const base = sheet.href ?? window.location.href;
    for (const rule of Array.from(rules)) {
      let cssText = rule.cssText;
      for (const value of cssUrls(cssText)) {
        const absolute = sameOriginAbsolute(value, base);
        if (absolute) {
          urls.add(absolute);
          cssText = cssText.split(value).join(absolute);
        }
      }
      chunks.push(cssText);
    }
  }

  return {
    text: chunks.join("\n"),
    urls,
    externalLinks: externalLinks.join("\n"),
  };
}

function cssUrls(css: string): string[] {
  const urls: string[] = [];
  const expression = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/g;
  for (const match of css.matchAll(expression)) {
    const value = match[2]?.trim();
    if (value) {
      urls.push(value);
    }
  }
  return urls;
}

function sameOriginAbsolute(value: string, base = window.location.href): string | null {
  if (
    !value ||
    value.startsWith("data:") ||
    value.startsWith("#") ||
    value.startsWith("mailto:") ||
    value.startsWith("javascript:")
  ) {
    return null;
  }
  try {
    const url = new URL(value, base);
    if (url.protocol === "blob:") {
      return url.toString();
    }
    return url.origin === window.location.origin && /^https?:$/.test(url.protocol)
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

async function fetchSameOriginAssets(
  urls: Set<string>,
  onProgress: (current: number, total: number) => void,
): Promise<Map<string, AssetEntry>> {
  const assets = new Map<string, AssetEntry>();
  const usedNames = new Set<string>();
  const candidates = [...urls];
  for (const [index, absolute] of candidates.entries()) {
    try {
      const response = await fetch(absolute);
      if (response.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        const name = uniqueAssetName(absolute, response.headers.get("content-type"), usedNames);
        assets.set(absolute, { name, bytes });
      }
    } catch {
      // A failed asset stays at its original URL in the generated HTML.
    }
    onProgress(index + 1, candidates.length);
  }
  return assets;
}

function uniqueAssetName(
  absoluteUrl: string,
  contentType: string | null,
  used: Set<string>,
): string {
  const url = new URL(absoluteUrl);
  const pathName = url.pathname.split("/").pop() || "asset";
  const decoded = decodeURIComponent(pathName);
  const hasExtension = /\.[a-z0-9]{1,8}$/i.test(decoded);
  const withExtension = hasExtension ? decoded : `${decoded}.${extensionFor(contentType)}`;
  const base = safeFilenameBase(withExtension, "asset.bin");
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  const dot = base.lastIndexOf(".");
  const hash = shortHash(absoluteUrl);
  const unique = dot > 0 ? `${base.slice(0, dot)}-${hash}${base.slice(dot)}` : `${base}-${hash}`;
  used.add(unique);
  return unique;
}

function extensionFor(contentType: string | null): string {
  const type = contentType?.split(";")[0].trim().toLowerCase();
  const known: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/gif": "gif",
    "image/svg+xml": "svg",
    "image/webp": "webp",
    "font/woff": "woff",
    "font/woff2": "woff2",
    "font/ttf": "ttf",
    "video/mp4": "mp4",
  };
  return (type && known[type]) || "bin";
}

function serializeFrame(frame: HTMLElement, assets: Map<string, AssetEntry>): string {
  const clone = frame.cloneNode(true) as HTMLElement;
  for (const element of clone.querySelectorAll<HTMLElement>("*")) {
    for (const attribute of ["src", "poster"] as const) {
      const value = element.getAttribute(attribute);
      const absolute = value ? sameOriginAbsolute(value) : null;
      const asset = absolute ? assets.get(absolute) : undefined;
      if (asset) {
        element.setAttribute(attribute, `assets/${asset.name}`);
      }
    }
    const srcset = element.getAttribute("srcset");
    if (srcset) {
      element.setAttribute(
        "srcset",
        srcset
          .split(",")
          .map((candidate) => {
            const [value, ...descriptor] = candidate.trim().split(/\s+/);
            const absolute = value ? sameOriginAbsolute(value) : null;
            const asset = absolute ? assets.get(absolute) : undefined;
            return [asset ? `assets/${asset.name}` : value, ...descriptor]
              .filter(Boolean)
              .join(" ");
          })
          .join(", "),
      );
    }
  }
  return clone.innerHTML;
}

function rewriteCssUrls(css: string, assets: Map<string, AssetEntry>): string {
  return css.replace(
    /url\(\s*(['"]?)([^)'"]+)\1\s*\)/g,
    (source, _quote: string, value: string) => {
      const absolute = sameOriginAbsolute(value);
      const asset = absolute ? assets.get(absolute) : undefined;
      return asset ? `url("./assets/${asset.name}")` : source;
    },
  );
}

function buildHtml(input: {
  title: string;
  pagesHtml: string[];
  bundledCss: string;
  externalLinks: string;
}): string {
  const pages = input.pagesHtml
    .map(
      (page, index) =>
        `<div class="deck-export-page" data-index="${index}"${index === 0 ? "" : " hidden"}>${page}</div>`,
    )
    .join("");
  const css = input.bundledCss.replace(/<\/style/gi, "<\\/style");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(input.title)}</title>
${input.externalLinks}
<style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #000; }
.deck-export-stage { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; }
.deck-export-frame { position: relative; width: 1920px; height: 1080px; flex-shrink: 0; overflow: hidden; transform-origin: center; background: #fff; }
.deck-export-page { position: absolute; inset: 0; }
.deck-export-page[hidden] { display: none !important; }
.deck-export-counter { position: fixed; bottom: 12px; left: 50%; z-index: 10; padding: 3px 10px; border-radius: 999px; color: #fff; background: rgba(0,0,0,.55); font: 12px/1.4 system-ui,sans-serif; transform: translateX(-50%); }
</style>
<style>${css}</style>
</head>
<body>
<div class="deck-export-stage"><div class="deck-export-frame" id="deck-export-frame">${pages}</div></div>
<div class="deck-export-counter"><span id="deck-export-current">1</span> / ${input.pagesHtml.length}</div>
<script>
(function () {
  var pages = document.querySelectorAll(".deck-export-page");
  var frame = document.getElementById("deck-export-frame");
  var current = document.getElementById("deck-export-current");
  var index = 0;
  function fit() {
    frame.style.transform = "scale(" + Math.min(innerWidth / 1920, innerHeight / 1080) + ")";
  }
  function go(next) {
    index = Math.max(0, Math.min(pages.length - 1, next));
    pages.forEach(function (page, pageIndex) { page.hidden = pageIndex !== index; });
    current.textContent = String(index + 1);
  }
  addEventListener("resize", fit);
  addEventListener("keydown", function (event) {
    if (["ArrowRight", "ArrowDown", "PageDown", " "].indexOf(event.key) >= 0) {
      event.preventDefault(); go(index + 1);
    } else if (["ArrowLeft", "ArrowUp", "PageUp"].indexOf(event.key) >= 0) {
      event.preventDefault(); go(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault(); go(0);
    } else if (event.key === "End") {
      event.preventDefault(); go(pages.length - 1);
    }
  });
  fit(); go(0);
})();
</script>
</body>
</html>`;
}

function shortHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
