import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { DeckDetail } from "@/features/decks/types";

import { DeckEditorWorkspace } from "./deck-editor";

const detail: DeckDetail = {
  deck: {
    id: "deck-viewer",
    ownerId: "user-owner",
    organizationId: null,
    title: "Viewer deck",
    description: null,
    visibility: "private",
    themeId: null,
    currentRevision: 3,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
  },
  revision: {
    id: "revision-three",
    deckId: "deck-viewer",
    revision: 3,
    document: {
      schemaVersion: 1,
      pages: [
        {
          id: "page-one",
          template: "cover",
          title: "A view-only presentation",
          notes: "Visible speaker note",
        },
      ],
    },
    createdBy: "user-owner",
    createdAt: "2026-01-01T00:00:00.000Z",
    message: null,
  },
  access: "viewer",
  theme: null,
  themes: [],
  assets: [],
};

describe("DeckEditorWorkspace viewer behavior", () => {
  it("renders presentation navigation without mutation controls or editable forms", () => {
    const html = renderToStaticMarkup(<DeckEditorWorkspace initialDetail={detail} />);

    expect(html).toContain('data-access="viewer"');
    expect(html).toContain("View only");
    expect(html).toContain("Visible speaker note");
    expect(html).toContain("Present");
    expect(html).toContain("Editable PowerPoint");
    expect(html).toContain("PDF");
    expect(html).toContain("HTML");
    expect(html).toContain('aria-controls="slide-properties-panel"');
    expect(html).toContain("Slide details");
    expect(html).toContain('id="slide-properties-panel"');
    expect(html).not.toContain('aria-label="Save now"');
    expect(html).not.toContain('aria-label="Undo"');
    expect(html).not.toContain("Duplicate current slide");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("<input");
  });

  it("offers named theme and asset selectors to editors instead of raw identifier fields", () => {
    const timestamp = "2026-01-01T00:00:00.000Z";
    const theme = {
      id: "theme-test",
      organizationId: null,
      name: "Named theme",
      description: null,
      tokens: {
        palette: { bg: "#ffffff", text: "#111111", accent: "#ff5500" },
        fonts: { display: "Georgia", body: "Arial" },
        typeScale: { hero: 120, body: 32 },
        radius: 8,
      },
      isDefault: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const asset = {
      id: "asset-test",
      organizationId: null,
      ownerId: null,
      fileName: "Cover artwork.svg",
      mediaType: "image/svg+xml",
      byteSize: 100,
      storageKey: "/assets/library/cover.svg",
      altText: "Cover artwork",
      attributionNotes: null,
      createdAt: timestamp,
    };
    const html = renderToStaticMarkup(
      <DeckEditorWorkspace
        initialDetail={{
          ...detail,
          deck: { ...detail.deck, themeId: theme.id },
          access: "editor",
          theme,
          themes: [theme],
          assets: [asset],
        }}
      />,
    );

    expect(html).toContain('aria-label="Deck theme"');
    expect(html).toContain("Edit slide");
    expect(html).toContain("Named theme");
    expect(html).toContain("Cover artwork.svg");
    expect(html).not.toContain("Background asset ID");
    expect(html).not.toContain(">Asset ID<");
  });
});
