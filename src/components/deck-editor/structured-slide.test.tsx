import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DeckDocumentV1Schema } from "@/domain/deck-document";
import { DEFAULT_DESIGN_TOKENS } from "@/features/deck-editor/rendering";

import { StructuredSlide } from "./structured-slide";

const pages = DeckDocumentV1Schema.parse({
  schemaVersion: 1,
  pages: [
    {
      id: "cover",
      template: "cover",
      eyebrow: "Opening",
      title: "Cover title",
      subtitle: "Cover subtitle",
      presenter: "Presenter",
      backgroundAssetId: "missing-cover",
      notes: "",
    },
    {
      id: "section",
      template: "section",
      label: "01",
      title: "Section title",
      subtitle: "Section subtitle",
      notes: "",
    },
    {
      id: "bullets",
      template: "bullets",
      title: "Bullets title",
      items: [{ text: "First point", detail: "Supporting detail" }],
      notes: "",
    },
    {
      id: "two-column",
      template: "two-column",
      title: "Two column title",
      left: { heading: "Left", body: "Left body" },
      right: { heading: "Right", items: [{ text: "Right point" }] },
      notes: "",
    },
    {
      id: "cards",
      template: "cards",
      title: "Cards title",
      cards: [{ title: "Card one", body: "Card body", assetId: "missing-card" }],
      notes: "",
    },
    {
      id: "quote",
      template: "quote",
      quote: "A memorable quote.",
      attribution: "Ada",
      role: "Pioneer",
      notes: "",
    },
    {
      id: "image-focus",
      template: "image-focus",
      title: "Image title",
      assetId: "missing-image",
      alt: "Missing image",
      caption: "Image caption",
      fit: "contain",
      notes: "",
    },
    {
      id: "closing",
      template: "closing",
      title: "Closing title",
      subtitle: "Closing subtitle",
      callToAction: { label: "Take action", url: "https://example.test" },
      contact: "hello@example.test",
      notes: "",
    },
  ],
}).pages;

describe("StructuredSlide", () => {
  it("renders every trusted page template with theme tokens", () => {
    for (const [index, page] of pages.entries()) {
      const html = renderToStaticMarkup(
        <StructuredSlide
          page={page}
          tokens={{
            ...DEFAULT_DESIGN_TOKENS,
            palette: { bg: "#101010", text: "#fefefe", accent: "#22cc88" },
          }}
          pageNumber={index + 1}
          pageCount={pages.length}
        />,
      );

      expect(html).toContain(`data-template="${page.template}"`);
      expect(html).toContain("--slide-bg:#101010");
      expect(html).toContain("--slide-accent:#22cc88");
      expect(html).not.toContain("<script");
    }
  });

  it("renders graceful placeholders for referenced assets without sources", () => {
    const cover = renderToStaticMarkup(<StructuredSlide page={pages[0]} />);
    const cards = renderToStaticMarkup(<StructuredSlide page={pages[4]} />);
    const image = renderToStaticMarkup(<StructuredSlide page={pages[6]} />);

    expect(cover).toContain("Asset unavailable");
    expect(cards).toContain("missing-card");
    expect(image).toContain("missing-image");
  });
});
