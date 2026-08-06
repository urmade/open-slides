import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SEEDED_ASSETS, SEEDED_THEMES } from "@/server/adapters/local/library-seeds";

import { AssetCatalog } from "./asset-catalog";
import { ThemeCatalog } from "./theme-catalog";

describe("library catalogs", () => {
  it("renders structured theme token previews", () => {
    const html = renderToStaticMarkup(<ThemeCatalog themes={SEEDED_THEMES} />);

    expect(html).toContain("Cursor Brand Simple");
    expect(html).toContain("Replit");
    expect(html).toContain("Aurora");
    expect(html).toContain("Bright Sans");
    expect(html).toContain("Default");
  });

  it("renders all seeded SVG assets with attribution", () => {
    const html = renderToStaticMarkup(<AssetCatalog assets={SEEDED_ASSETS} />);

    expect(html.match(/asset-catalog-card/g)).toHaveLength(4);
    expect(html).toContain("/assets/library/title_slide.svg");
    expect(html).toContain("Cursor brand artwork");
  });
});
