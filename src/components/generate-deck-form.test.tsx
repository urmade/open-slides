import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Asset, Theme } from "@/domain/entities";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { GenerateDeckForm } from "./generate-deck-form";

const timestamp = "2026-01-01T00:00:00.000Z";
const theme: Theme = {
  id: "theme-cursor-brand",
  organizationId: null,
  name: "Cursor Brand Simple",
  description: "Warm neutral slides with restrained orange accents.",
  tokens: {
    palette: { bg: "#F7F7F4", text: "#26251E", accent: "#F54E00" },
    fonts: { display: "Helvetica", body: "Helvetica" },
    typeScale: { hero: 96, body: 34 },
    radius: 4,
  },
  isDefault: true,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const asset: Asset = {
  id: "asset-cover",
  organizationId: null,
  ownerId: null,
  fileName: "title_slide.svg",
  mediaType: "image/svg+xml",
  byteSize: 100,
  storageKey: "/assets/library/title_slide.svg",
  altText: "Cover",
  attributionNotes: "Cursor brand",
  createdAt: timestamp,
};

describe("GenerateDeckForm", () => {
  it("renders title, prompt, theme, page count, cover, and visibility controls", () => {
    const html = renderToStaticMarkup(
      <GenerateDeckForm
        themes={[theme]}
        assets={[asset]}
        organizations={[{ id: "org-test", name: "Test Org", slug: "test-org" }]}
      />,
    );

    expect(html).toContain("Turn a brief into an editable first draft.");
    expect(html).toContain("Prompt or brief");
    expect(html).toContain("Cursor Brand Simple");
    expect(html).toContain("Page count");
    expect(html).toContain("title_slide.svg");
    expect(html).toContain("Organization");
    expect(html).toContain("Generate deck");
  });
});
