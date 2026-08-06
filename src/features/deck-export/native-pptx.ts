// DOM scene extraction is adapted from open-slide's MIT-licensed browser exporter.
// Copyright (c) 2026 Yiwei Ho. See ./OPEN-SLIDE-NOTICE.md.

import PptxGenJS from "pptxgenjs";

import { SLIDE_WIDTH } from "@/features/deck-editor/rendering";

import { mountSlideModule } from "./mount";
import { waitUntilExportReady } from "./print-ready";
import type { BrowserExportOptions, BrowserExportResult, TrustedSlideModule } from "./types";

const SLIDE_WIDTH_INCHES = 13.333;
const PIXELS_TO_INCHES = SLIDE_WIDTH_INCHES / SLIDE_WIDTH;
const PIXELS_TO_POINTS = PIXELS_TO_INCHES * 72;
const ATOMIC_RASTER_TAGS = new Set(["CANVAS", "IFRAME", "OBJECT", "SVG", "VIDEO"]);
const FROZEN_PROPERTIES = ["opacity", "transform", "filter", "clip-path"] as const;
const GOOGLE_SLIDES_SAFE_FONTS = new Set(
  [
    "Arial",
    "Arial Narrow",
    "Comic Sans MS",
    "Courier New",
    "Georgia",
    "Inter",
    "Lato",
    "Merriweather",
    "Montserrat",
    "Nunito",
    "Open Sans",
    "Oswald",
    "Playfair Display",
    "Poppins",
    "Raleway",
    "Roboto",
    "Roboto Condensed",
    "Source Sans 3",
    "Times New Roman",
    "Trebuchet MS",
    "Verdana",
  ].map((font) => font.toLowerCase()),
);

export type NativeBounds = { x: number; y: number; w: number; h: number };
export type NativeColor = { color: string; transparency: number };

export type NativeSceneElement =
  | {
      kind: "shape";
      bounds: NativeBounds;
      fill?: NativeColor;
      line?: NativeColor & { width: number };
      radius: number;
    }
  | {
      kind: "text";
      bounds: NativeBounds;
      text: string;
      color: NativeColor;
      fontFace: string;
      fontSize: number;
      bold: boolean;
      italic: boolean;
      align: "left" | "center" | "right" | "justify";
      valign: "top" | "middle" | "bottom";
      wrap: boolean;
    }
  | {
      kind: "image";
      bounds: NativeBounds;
      data: string;
      fit: "contain" | "cover" | "fill";
      transparency: number;
      altText?: string;
    }
  | {
      kind: "raster";
      bounds: NativeBounds;
      data: string;
    };

export type NativeSlideScene = {
  elements: NativeSceneElement[];
  fallbackCount: number;
  background?: NativeColor;
  notes?: string;
};

export async function exportNativePptx(
  slide: TrustedSlideModule,
  options: BrowserExportOptions,
): Promise<BrowserExportResult> {
  const total = slide.pages.length;
  let fallbackCount = 0;
  options.onProgress?.({
    format: "pptx",
    phase: "preparing",
    current: 0,
    total,
    percent: 0,
    fallbackCount,
  });
  const capture = mountSlideModule(slide, { containerClassName: "deck-export-capture" });

  try {
    await waitUntilExportReady(capture.container, capture.frames, {
      onSettled: (current) =>
        options.onProgress?.({
          format: "pptx",
          phase: "preparing",
          current,
          total,
          percent: total === 0 ? 0 : (current / total) * 15,
          fallbackCount,
        }),
    });

    const scenes: NativeSlideScene[] = [];
    for (const [index, frame] of capture.frames.entries()) {
      freezeForCapture(frame);
      const scene = await extractNativeSlideScene(frame, slide.notes[index]);
      scenes.push(scene);
      fallbackCount += scene.fallbackCount;
      options.onProgress?.({
        format: "pptx",
        phase: "processing",
        current: index + 1,
        total,
        percent: 15 + ((index + 1) / total) * 75,
        fallbackCount,
      });
    }

    options.onProgress?.({
      format: "pptx",
      phase: "generating",
      current: total,
      total,
      percent: 95,
      fallbackCount,
    });
    const blob = await buildNativePptx(scenes, slide.title);
    downloadBlob(blob, options.filename);
    options.onProgress?.({
      format: "pptx",
      phase: "done",
      current: total,
      total,
      percent: 100,
      fallbackCount,
    });
    return { filename: options.filename, fallbackCount };
  } finally {
    capture.dispose();
  }
}

export async function extractNativeSlideScene(
  frame: HTMLElement,
  notes?: string,
): Promise<NativeSlideScene> {
  const frameRect = frame.getBoundingClientRect();
  const elements: NativeSceneElement[] = [];
  let fallbackCount = 0;
  let background = resolveCssColor(getComputedStyle(frame).backgroundColor);

  const visit = async (element: Element): Promise<void> => {
    if (!(element instanceof HTMLElement || element instanceof SVGElement)) {
      return;
    }
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (!isVisible(style, rect, frameRect)) {
      return;
    }

    if (
      requiresAtomicRaster(element, style) ||
      hasUnsupportedDecoration(style) ||
      hasVisiblePseudoElement(element) ||
      clipsDescendants(element, style, rect, frameRect)
    ) {
      elements.push(await rasterize(element, rect, frameRect));
      fallbackCount += 1;
      return;
    }

    const shape = shapeFromElement(style, rect, frameRect);
    if (
      shape?.fill &&
      shape.fill.transparency === 0 &&
      !shape.line &&
      coversFrame(rect, frameRect)
    ) {
      background = shape.fill;
    } else if (shape) {
      elements.push(shape);
    }

    if (element instanceof HTMLImageElement) {
      const data = await sourceToDataUri(element.currentSrc || element.src);
      if (data) {
        elements.push({
          kind: "image",
          bounds: relativeBounds(rect, frameRect),
          data,
          fit: imageFit(style.objectFit),
          transparency: opacityToTransparency(style.opacity),
          altText: element.alt || undefined,
        });
      } else {
        elements.push(await rasterize(element, rect, frameRect));
        fallbackCount += 1;
      }
      return;
    }

    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) {
        continue;
      }
      const text = normalizeText(node.textContent ?? "", style.whiteSpace);
      if (!text) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const textRect = range.getBoundingClientRect();
      if (textRect.width <= 0 || textRect.height <= 0) {
        continue;
      }
      elements.push(textFromNode(text, style, textRect, rect, frameRect));
    }

    for (const child of sortedChildren(element)) {
      await visit(child);
    }
  };

  for (const child of sortedChildren(frame)) {
    await visit(child);
  }
  return { elements, fallbackCount, background, notes };
}

export async function buildNativePptx(scenes: NativeSlideScene[], title: string): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Grok Slides";
  pptx.company = "Grok Slides";
  pptx.subject = "Editable browser export";
  pptx.title = title;
  pptx.theme = {
    headFontFace: "Arial",
    bodyFontFace: "Arial",
  };

  for (const scene of scenes) {
    const slide = pptx.addSlide();
    slide.background = { color: scene.background?.color ?? "FFFFFF" };
    for (const element of scene.elements) {
      const position = toPptxPosition(element.bounds);
      if (element.kind === "shape") {
        slide.addShape(element.radius > 0 ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, {
          ...position,
          rectRadius: normalizedRadius(element.radius, element.bounds),
          fill: element.fill
            ? {
                color: element.fill.color,
                transparency: element.fill.transparency,
              }
            : { color: "FFFFFF", transparency: 100 },
          line: element.line
            ? {
                color: element.line.color,
                transparency: element.line.transparency,
                width: element.line.width,
              }
            : { color: "FFFFFF", transparency: 100 },
        });
      } else if (element.kind === "text") {
        slide.addText(element.text, {
          ...position,
          margin: 0,
          fit: "shrink",
          breakLine: false,
          wrap: element.wrap,
          color: element.color.color,
          transparency: element.color.transparency,
          fontFace: googleSlidesFontFace(element.fontFace),
          fontSize: element.fontSize,
          bold: element.bold,
          italic: element.italic,
          align: element.align,
          valign: element.valign,
        });
      } else {
        slide.addImage({
          ...position,
          data: element.data,
          sizing:
            element.kind === "image" && element.fit !== "fill"
              ? { type: element.fit, w: position.w, h: position.h }
              : undefined,
          transparency: element.kind === "image" ? element.transparency : 0,
          altText: element.kind === "image" ? element.altText : "Raster fallback",
        });
      }
    }
    if (scene.notes) {
      slide.addNotes(scene.notes);
    }
  }

  const output = await pptx.write({ outputType: "blob", compression: true });
  if (!(output instanceof Blob)) {
    throw new Error("The PPTX generator did not return a browser Blob.");
  }
  return output;
}

export function parseCssColor(value: string): NativeColor | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized === "transparent") {
    return undefined;
  }
  const hex = normalized.match(/^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i);
  if (hex) {
    const source = hex[1];
    const expanded =
      source.length === 3
        ? source
            .split("")
            .map((part) => part + part)
            .join("")
        : source;
    const alpha = expanded.length === 8 ? Number.parseInt(expanded.slice(6), 16) / 255 : 1;
    return {
      color: expanded.slice(0, 6).toUpperCase(),
      transparency: (1 - alpha) * 100,
    };
  }

  const rgb = normalized.match(/^rgba?\(([^)]+)\)$/);
  if (!rgb) {
    return undefined;
  }
  const parts = rgb[1].split(/[,\s/]+/).filter(Boolean);
  if (parts.length < 3) {
    return undefined;
  }
  const channels = parts.slice(0, 3).map((part) => {
    if (part.endsWith("%")) {
      return Math.round((Number.parseFloat(part) / 100) * 255);
    }
    return Number.parseFloat(part);
  });
  if (channels.some((channel) => !Number.isFinite(channel))) {
    return undefined;
  }
  const alphaPart = parts[3];
  const alpha = alphaPart
    ? alphaPart.endsWith("%")
      ? Number.parseFloat(alphaPart) / 100
      : Number.parseFloat(alphaPart)
    : 1;
  return {
    color: channels
      .map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase(),
    transparency: (1 - clamp(alpha, 0, 1)) * 100,
  };
}

export function relativeBounds(rect: DOMRect, frameRect: DOMRect): NativeBounds {
  return {
    x: rect.left - frameRect.left,
    y: rect.top - frameRect.top,
    w: rect.width,
    h: rect.height,
  };
}

export function requiresAtomicRaster(element: Element, style: CSSStyleDeclaration): boolean {
  if ((element as HTMLElement).dataset?.pptxRaster !== undefined) {
    return true;
  }
  if (ATOMIC_RASTER_TAGS.has(element.tagName)) {
    return true;
  }
  if (style.mixBlendMode !== "normal" || style.backdropFilter !== "none") {
    return true;
  }
  const radius = Number.parseFloat(style.borderTopLeftRadius) || 0;
  if (element.tagName === "IMG" && radius > 0) {
    return true;
  }
  if (
    (style.clipPath && style.clipPath !== "none") ||
    (radius > 0 &&
      (style.overflow === "hidden" ||
        style.overflowX === "hidden" ||
        style.overflowY === "hidden") &&
      element.children.length > 0)
  ) {
    return true;
  }
  const opacity = Number.parseFloat(style.opacity);
  if (Number.isFinite(opacity) && opacity < 1 && element.children.length > 0) {
    return true;
  }
  const transform = style.transform;
  if (!transform || transform === "none") {
    return false;
  }
  const matrix = transform.match(/^matrix\(([^)]+)\)$/);
  if (!matrix) {
    return true;
  }
  const values = matrix[1].split(",").map(Number);
  return (
    values.length !== 6 ||
    Math.abs(values[0] - 1) > 0.0001 ||
    Math.abs(values[1]) > 0.0001 ||
    Math.abs(values[2]) > 0.0001 ||
    Math.abs(values[3] - 1) > 0.0001
  );
}

export function googleSlidesFontFace(fontFace: string): string {
  const normalized = fontFace.trim().replace(/^['"]|['"]$/g, "");
  return GOOGLE_SLIDES_SAFE_FONTS.has(normalized.toLowerCase()) ? normalized : "Arial";
}

function shapeFromElement(
  style: CSSStyleDeclaration,
  rect: DOMRect,
  frameRect: DOMRect,
): Extract<NativeSceneElement, { kind: "shape" }> | undefined {
  const resolvedFill = resolveCssColor(style.backgroundColor);
  const fill = resolvedFill && resolvedFill.transparency < 99.999 ? resolvedFill : undefined;
  const borders = readBorderEdges(style);
  if (!fill && borders.length === 0) {
    return undefined;
  }
  const uniformBorder =
    borders.length === 4 && borders.every((edge) => sameBorder(edge, borders[0]));
  const line = uniformBorder
    ? {
        ...combineOpacity(borders[0].color, Number.parseFloat(style.opacity)),
        width: Math.max(1, borders[0].width * PIXELS_TO_POINTS),
      }
    : undefined;

  return {
    kind: "shape",
    bounds: relativeBounds(rect, frameRect),
    fill: fill ? combineOpacity(fill, Number.parseFloat(style.opacity)) : undefined,
    line,
    radius: Number.parseFloat(style.borderTopLeftRadius) || 0,
  };
}

type BorderEdge = { width: number; color: NativeColor };

function readBorderEdges(style: CSSStyleDeclaration): BorderEdge[] {
  const edges: BorderEdge[] = [];
  for (const side of ["top", "right", "bottom", "left"] as const) {
    const width = Number.parseFloat(style.getPropertyValue(`border-${side}-width`));
    const borderStyle = style.getPropertyValue(`border-${side}-style`);
    const color = resolveCssColor(style.getPropertyValue(`border-${side}-color`));
    if (!Number.isFinite(width) || width <= 0 || borderStyle === "none" || !color) {
      continue;
    }
    edges.push({ width, color });
  }
  return edges;
}

function sameBorder(left: BorderEdge, right: BorderEdge | undefined): boolean {
  return (
    right !== undefined &&
    Math.abs(left.width - right.width) < 0.05 &&
    left.color.color === right.color.color &&
    Math.abs(left.color.transparency - right.color.transparency) < 0.5
  );
}

function textFromNode(
  text: string,
  style: CSSStyleDeclaration,
  textRect: DOMRect,
  containerRect: DOMRect,
  frameRect: DOMRect,
): NativeSceneElement {
  const color = combineOpacity(
    resolveCssColor(style.color) ?? { color: "000000", transparency: 0 },
    Number.parseFloat(style.opacity),
  );
  const weight = Number.parseInt(style.fontWeight, 10);
  const fontSizePixels = Number.parseFloat(style.fontSize);
  return {
    kind: "text",
    bounds: textBounds(textRect, containerRect, frameRect, fontSizePixels),
    text,
    color,
    fontFace: style.fontFamily.split(",")[0]?.replace(/['"]/g, "").trim() || "Arial",
    fontSize: Math.max(1, fontSizePixels * PIXELS_TO_POINTS),
    bold: Number.isFinite(weight) ? weight >= 600 : style.fontWeight === "bold",
    italic: style.fontStyle === "italic" || style.fontStyle === "oblique",
    align: inferTextAlign(style),
    valign: inferTextValign(textRect, containerRect, style),
    wrap: !(style.whiteSpace === "nowrap" || style.whiteSpace === "pre"),
  };
}

function textBounds(
  textRect: DOMRect,
  containerRect: DOMRect,
  frameRect: DOMRect,
  fontSizePixels: number,
): NativeBounds {
  const measured = relativeBounds(textRect, frameRect);
  const container = relativeBounds(containerRect, frameRect);
  const contained =
    containerRect.left <= textRect.left + 0.5 &&
    containerRect.top <= textRect.top + 0.5 &&
    containerRect.right >= textRect.right - 0.5 &&
    containerRect.bottom >= textRect.bottom - 0.5;
  const bounds =
    contained && container.w >= measured.w && container.h >= measured.h
      ? { ...container }
      : { ...measured };
  bounds.h = Math.max(bounds.h, (Number.isFinite(fontSizePixels) ? fontSizePixels : 16) * 1.35);
  const right = Math.min(frameRect.width, bounds.x + bounds.w);
  const bottom = Math.min(frameRect.height, bounds.y + bounds.h);
  bounds.x = Math.max(0, bounds.x);
  bounds.y = Math.max(0, bounds.y);
  bounds.w = Math.max(1, right - bounds.x);
  bounds.h = Math.max(1, bottom - bounds.y);
  return bounds;
}

function inferTextAlign(style: CSSStyleDeclaration): "left" | "center" | "right" | "justify" {
  if (
    style.textAlign === "center" ||
    style.textAlign === "right" ||
    style.textAlign === "justify"
  ) {
    return style.textAlign;
  }
  if (style.display.includes("flex")) {
    const horizontal = style.flexDirection.startsWith("column")
      ? style.alignItems
      : style.justifyContent;
    if (horizontal === "center") {
      return "center";
    }
    if (horizontal === "flex-end" || horizontal === "end") {
      return "right";
    }
  }
  return "left";
}

function inferTextValign(
  textRect: DOMRect,
  containerRect: DOMRect,
  style: CSSStyleDeclaration,
): "top" | "middle" | "bottom" {
  if (style.display.includes("flex")) {
    const vertical = style.flexDirection.startsWith("column")
      ? style.justifyContent
      : style.alignItems;
    if (vertical === "center") {
      return "middle";
    }
    if (vertical === "flex-end" || vertical === "end") {
      return "bottom";
    }
  }
  const topGap = Math.max(0, textRect.top - containerRect.top);
  const bottomGap = Math.max(0, containerRect.bottom - textRect.bottom);
  const tolerance = Math.max(2, containerRect.height * 0.12);
  if (Math.abs(topGap - bottomGap) <= tolerance) {
    return "middle";
  }
  return bottomGap + tolerance < topGap ? "bottom" : "top";
}

function resolveCssColor(value: string): NativeColor | undefined {
  const parsed = parseCssColor(value);
  if (parsed || typeof document === "undefined") {
    return parsed;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) {
    return undefined;
  }
  try {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    if (alpha === 0) {
      return undefined;
    }
    return {
      color: [red, green, blue]
        .map((channel) => channel.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase(),
      transparency: 100 - (alpha / 255) * 100,
    };
  } catch {
    return undefined;
  }
}

function hasUnsupportedDecoration(style: CSSStyleDeclaration): boolean {
  return (
    style.backgroundImage !== "none" ||
    style.filter !== "none" ||
    (style.maskImage !== undefined && style.maskImage !== "none")
  );
}

function hasVisiblePseudoElement(element: Element): boolean {
  return ["::before", "::after"].some((pseudo) => {
    const style = getComputedStyle(element, pseudo);
    return style.content !== "none" && style.content !== "normal" && style.display !== "none";
  });
}

function clipsDescendants(
  element: Element,
  style: CSSStyleDeclaration,
  rect: DOMRect,
  frameRect: DOMRect,
): boolean {
  if (element.children.length === 0 || coversFrame(rect, frameRect)) {
    return false;
  }
  return (
    style.overflow === "hidden" ||
    style.overflow === "clip" ||
    style.overflowX === "hidden" ||
    style.overflowX === "clip" ||
    style.overflowY === "hidden" ||
    style.overflowY === "clip"
  );
}

function coversFrame(rect: DOMRect, frameRect: DOMRect): boolean {
  return (
    Math.abs(rect.left - frameRect.left) < 0.5 &&
    Math.abs(rect.top - frameRect.top) < 0.5 &&
    Math.abs(rect.width - frameRect.width) < 0.5 &&
    Math.abs(rect.height - frameRect.height) < 0.5
  );
}

function sortedChildren(element: Element): Element[] {
  return Array.from(element.children)
    .map((child, index) => ({
      child,
      index,
      z: Number.parseInt(getComputedStyle(child).zIndex, 10) || 0,
    }))
    .sort((left, right) => left.z - right.z || left.index - right.index)
    .map(({ child }) => child);
}

function isVisible(style: CSSStyleDeclaration, rect: DOMRect, frameRect: DOMRect): boolean {
  if (style.display === "none" || style.visibility === "hidden") {
    return false;
  }
  if (Number.parseFloat(style.opacity) <= 0 || rect.width <= 0 || rect.height <= 0) {
    return false;
  }
  return !(
    rect.right <= frameRect.left ||
    rect.bottom <= frameRect.top ||
    rect.left >= frameRect.right ||
    rect.top >= frameRect.bottom
  );
}

function normalizeText(text: string, whiteSpace: string): string {
  return whiteSpace.startsWith("pre") ? text : text.replace(/\s+/g, " ").trim();
}

function combineOpacity(color: NativeColor, opacity: number): NativeColor {
  const safeOpacity = Number.isFinite(opacity) ? clamp(opacity, 0, 1) : 1;
  return {
    color: color.color,
    transparency: 100 - (100 - color.transparency) * safeOpacity,
  };
}

function opacityToTransparency(value: string): number {
  const opacity = Number.parseFloat(value);
  return 100 - clamp(Number.isFinite(opacity) ? opacity : 1, 0, 1) * 100;
}

function imageFit(value: string): "contain" | "cover" | "fill" {
  return value === "contain" || value === "cover" ? value : "fill";
}

async function rasterize(
  element: Element,
  rect: DOMRect,
  frameRect: DOMRect,
): Promise<NativeSceneElement> {
  const { toPng } = await import("html-to-image");
  const data = await toPng(element as HTMLElement, {
    width: Math.max(1, Math.ceil(rect.width)),
    height: Math.max(1, Math.ceil(rect.height)),
    pixelRatio: 2,
    cacheBust: true,
  });
  return {
    kind: "raster",
    bounds: relativeBounds(rect, frameRect),
    data,
  };
}

async function sourceToDataUri(source: string): Promise<string | undefined> {
  if (!source) {
    return undefined;
  }
  if (source.startsWith("data:")) {
    return source;
  }
  try {
    const response = await fetch(source);
    if (!response.ok) {
      return undefined;
    }
    return blobToDataUri(await response.blob());
  } catch {
    return undefined;
  }
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function freezeForCapture(root: HTMLElement): void {
  for (const element of root.querySelectorAll<HTMLElement>("*")) {
    const style = getComputedStyle(element);
    for (const property of FROZEN_PROPERTIES) {
      element.style.setProperty(property, style.getPropertyValue(property), "important");
    }
    element.style.setProperty("animation", "none", "important");
    element.style.setProperty("transition", "none", "important");
  }
}

function normalizedRadius(radius: number, bounds: NativeBounds): number {
  const maximum = Math.min(bounds.w, bounds.h) / 2;
  return maximum > 0 ? clamp(radius / maximum, 0, 1) : 0;
}

function toPptxPosition(bounds: NativeBounds): { x: number; y: number; w: number; h: number } {
  return {
    x: bounds.x * PIXELS_TO_INCHES,
    y: bounds.y * PIXELS_TO_INCHES,
    w: Math.max(0.001, bounds.w * PIXELS_TO_INCHES),
    h: Math.max(0.001, bounds.h * PIXELS_TO_INCHES),
  };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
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
