import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { DeckSummary } from "@/features/decks/types";

import { DeckDashboard } from "./deck-dashboard";

const deck: DeckSummary = {
  id: "deck-sample",
  ownerId: "user-ada",
  organizationId: "org-analytical-engine",
  title: "The Analytical Engine",
  description: "A deterministic local sample deck.",
  visibility: "organization",
  themeId: "theme-editorial",
  currentRevision: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: null,
  access: "owner",
};

describe("DeckDashboard", () => {
  it("renders accessible deck metadata and owner actions", () => {
    const html = renderToStaticMarkup(
      <DeckDashboard
        initialDecks={[deck]}
        organizations={[
          {
            id: "org-analytical-engine",
            name: "Analytical Engine",
            slug: "analytical-engine",
          },
        ]}
        userId="user-ada"
      />,
    );

    expect(html).toContain("Presentations with a point of view.");
    expect(html).toContain("The Analytical Engine");
    expect(html).toContain("Owner");
    expect(html).toContain(">Edit<");
    expect(html).toContain("Duplicate");
    expect(html).toContain("Rename");
    expect(html).toContain("Delete");
    expect(html).toContain('href="/decks/new"');
    expect(html).toContain("Generate deck");
    expect(html).toContain("Create blank");
  });

  it("does not expose edit or delete actions to view-only users", () => {
    const html = renderToStaticMarkup(
      <DeckDashboard
        initialDecks={[{ ...deck, access: "viewer", ownerId: "user-grace" }]}
        organizations={[]}
        userId="user-ada"
      />,
    );

    expect(html).toContain("View only");
    expect(html).toContain(">Open<");
    expect(html).not.toContain(">Duplicate<");
    expect(html).not.toContain(">Rename<");
    expect(html).not.toContain(">Delete<");
  });
});
