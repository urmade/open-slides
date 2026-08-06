import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Asset, Theme } from "@/domain/entities";

import { documentToSlideModule } from "./adapter";

const timestamp = "2026-01-01T00:00:00.000Z";

const theme: Theme = {
  id: "theme-test",
  organizationId: null,
  name: "Test theme",
  description: null,
  tokens: {
    palette: { bg: "#101010", text: "#fefefe", accent: "#22cc88" },
    fonts: { display: "Georgia", body: "Arial" },
    typeScale: { hero: 150, body: 34 },
    radius: 10,
  },
  isDefault: false,
  createdAt: timestamp,
  updatedAt: timestamp,
};

const asset: Asset = {
  id: "asset-test",
  organizationId: null,
  ownerId: "user-test",
  fileName: "hero.png",
  mediaType: "image/png",
  byteSize: 42,
  storageKey: "/assets/hero.png",
  altText: "Hero",
  attributionNotes: null,
  createdAt: timestamp,
};

describe("documentToSlideModule", () => {
  it("creates only trusted structured page components and index-aligned notes", () => {
    const module = documentToSlideModule({
      title: "Trusted deck",
      theme,
      assets: [asset],
      document: {
        schemaVersion: 1,
        pages: [
          {
            id: "cover",
            template: "cover",
            title: "Trusted cover",
            backgroundAssetId: asset.id,
            notes: "Speaker note",
          },
          {
            id: "closing",
            template: "closing",
            title: "Trusted closing",
            notes: "",
          },
        ],
      },
    });

    expect(module.title).toBe("Trusted deck");
    expect(module.notes).toEqual(["Speaker note", undefined]);
    expect(module.pages).toHaveLength(2);
    const cover = renderToStaticMarkup(createElement(module.pages[0]));
    const closing = renderToStaticMarkup(createElement(module.pages[1]));
    expect(cover).toContain("Trusted cover");
    expect(cover).toContain("/assets/hero.png");
    expect(closing).toContain("02 / 02");
    expect(cover).not.toContain("<script");
  });

  it("rejects data that is not a DeckDocumentV1 instead of compiling it", () => {
    expect(() =>
      documentToSlideModule({
        title: "Untrusted",
        theme: null,
        assets: [],
        document: {
          schemaVersion: 1,
          pages: [{ id: "bad", template: "custom", code: "alert(1)", notes: "" }],
        } as never,
      }),
    ).toThrow();
  });
});
