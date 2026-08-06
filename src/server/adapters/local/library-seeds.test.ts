import { stat } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SEEDED_ASSETS, SEEDED_THEMES } from "./library-seeds";

describe("seeded theme and asset library", () => {
  it("contains the Cursor theme and selected reusable demo themes", () => {
    expect(SEEDED_THEMES.map((theme) => theme.id)).toEqual([
      "theme-cursor-brand",
      "theme-replit",
      "theme-aurora",
      "theme-bright-sans",
    ]);
  });

  it("points every seeded asset at a copied public SVG with matching metadata", async () => {
    expect(SEEDED_ASSETS).toHaveLength(4);
    for (const asset of SEEDED_ASSETS) {
      const file = await stat(path.join(process.cwd(), "public", asset.storageKey));
      expect(file.size).toBe(asset.byteSize);
      expect(asset.mediaType).toBe("image/svg+xml");
      expect(asset.attributionNotes).toContain("Cursor brand artwork");
    }
  });
});
