import { strFromU8, unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildNativePptx,
  extractNativeSlideScene,
  type NativeSlideScene,
  parseCssColor,
  requiresAtomicRaster,
} from "./native-pptx";

vi.mock("html-to-image", () => ({
  toPng: vi
    .fn()
    .mockResolvedValue(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XyW8WQAAAABJRU5ErkJggg==",
    ),
}));

const pixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XyW8WQAAAABJRU5ErkJggg==";

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("native PPTX scene extraction", () => {
  it("extracts editable shape, text, and image elements while counting raster fallback", async () => {
    const frame = document.createElement("div");
    const card = document.createElement("div");
    card.textContent = "Editable text";
    const image = document.createElement("img");
    image.src = pixel;
    image.alt = "Pixel";
    const fallback = document.createElement("div");
    fallback.dataset.pptxRaster = "";
    frame.append(card, image, fallback);

    frame.getBoundingClientRect = () => rect(0, 0, 1920, 1080);
    card.getBoundingClientRect = () => rect(100, 100, 500, 140);
    image.getBoundingClientRect = () => rect(700, 100, 200, 200);
    fallback.getBoundingClientRect = () => rect(950, 100, 180, 180);

    vi.spyOn(document, "createRange").mockReturnValue({
      selectNodeContents: vi.fn(),
      getBoundingClientRect: () => rect(120, 120, 300, 40),
    } as unknown as Range);
    vi.stubGlobal(
      "getComputedStyle",
      (element: Element, pseudo?: string | null) =>
        ({
          alignItems: "normal",
          backdropFilter: "none",
          backgroundColor: element === card ? "rgb(255, 255, 255)" : "rgba(0, 0, 0, 0)",
          backgroundImage: "none",
          borderTopLeftRadius: "0px",
          clipPath: "none",
          color: "rgb(17, 34, 51)",
          content: pseudo ? "none" : "normal",
          display: pseudo ? "none" : "block",
          filter: "none",
          flexDirection: "row",
          fontFamily: "Arial",
          fontSize: "32px",
          fontStyle: "normal",
          fontWeight: "700",
          justifyContent: "normal",
          maskImage: "none",
          mixBlendMode: "normal",
          objectFit: "contain",
          opacity: "1",
          overflow: "visible",
          overflowX: "visible",
          overflowY: "visible",
          textAlign: "left",
          transform: "none",
          visibility: "visible",
          whiteSpace: "normal",
          zIndex: "0",
          getPropertyValue: (name: string) => {
            if (name.endsWith("-width")) return "0px";
            if (name.endsWith("-style")) return "none";
            if (name.endsWith("-color")) return "rgba(0, 0, 0, 0)";
            return "";
          },
        }) as CSSStyleDeclaration,
    );

    const scene = await extractNativeSlideScene(frame, "Speaker note");

    expect(scene.notes).toBe("Speaker note");
    expect(scene.fallbackCount).toBe(1);
    expect(scene.elements.map((element) => element.kind)).toEqual([
      "shape",
      "text",
      "image",
      "raster",
    ]);
  });

  it("classifies explicit raster markers and parses browser colors", () => {
    const element = document.createElement("div");
    element.dataset.pptxRaster = "";
    expect(
      requiresAtomicRaster(element, {
        mixBlendMode: "normal",
        backdropFilter: "none",
      } as CSSStyleDeclaration),
    ).toBe(true);
    expect(parseCssColor("rgba(255, 0, 128, 0.25)")).toEqual({
      color: "FF0080",
      transparency: 75,
    });
  });

  it("writes editable objects and speaker notes into the PPTX package", async () => {
    const scene: NativeSlideScene = {
      fallbackCount: 1,
      background: { color: "F7F7F4", transparency: 0 },
      notes: "Speaker note",
      elements: [
        {
          kind: "shape",
          bounds: { x: 80, y: 80, w: 800, h: 240 },
          fill: { color: "112233", transparency: 0 },
          radius: 8,
        },
        {
          kind: "text",
          bounds: { x: 100, y: 100, w: 600, h: 100 },
          text: "Editable heading",
          color: { color: "FFFFFF", transparency: 0 },
          fontFace: "Arial",
          fontSize: 32,
          bold: true,
          italic: false,
          align: "left",
          valign: "top",
          wrap: true,
        },
        {
          kind: "raster",
          bounds: { x: 900, y: 200, w: 200, h: 200 },
          data: pixel,
        },
      ],
    };

    const blob = await buildNativePptx([scene], "Native export");
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const slideXml = strFromU8(files["ppt/slides/slide1.xml"]);

    expect(slideXml).toContain("Editable heading");
    expect(slideXml).toContain("112233");
    expect(slideXml).toContain("<p:pic>");
    expect(files["ppt/notesSlides/notesSlide1.xml"]).toBeDefined();
  });
});
