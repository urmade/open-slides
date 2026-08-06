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
    expect(html).not.toContain('aria-label="Save now"');
    expect(html).not.toContain('aria-label="Undo"');
    expect(html).not.toContain("Duplicate current slide");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("<input");
  });
});
