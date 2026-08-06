import { describe, expect, it } from "vitest";
import { filterAndSortDecks } from "./deck-list";
import type { DeckSummary } from "./types";

function deck(overrides: Partial<DeckSummary>): DeckSummary {
  return {
    id: "deck-default",
    ownerId: "user-ada",
    organizationId: null,
    title: "Default",
    description: null,
    visibility: "private",
    themeId: null,
    currentRevision: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    access: "owner",
    ...overrides,
  };
}

const decks = [
  deck({
    id: "deck-owned",
    title: "Zebra strategy",
    description: "Annual direction",
    updatedAt: "2026-03-01T00:00:00.000Z",
  }),
  deck({
    id: "deck-shared",
    ownerId: "user-grace",
    title: "Analytical Engine",
    visibility: "organization",
    organizationId: "org-test",
    access: "editor",
    createdAt: "2026-04-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  }),
];

describe("filterAndSortDecks", () => {
  it("searches titles and descriptions in English", () => {
    const result = filterAndSortDecks(decks, {
      filter: "all",
      query: "annual",
      sort: "updated",
      userId: "user-ada",
    });

    expect(result.map(({ id }) => id)).toEqual(["deck-owned"]);
  });

  it("filters shared organization decks and applies title sorting without mutating input", () => {
    const originalOrder = decks.map(({ id }) => id);
    const result = filterAndSortDecks(decks, {
      filter: "shared",
      query: "",
      sort: "title",
      userId: "user-ada",
    });

    expect(result.map(({ id }) => id)).toEqual(["deck-shared"]);
    expect(decks.map(({ id }) => id)).toEqual(originalOrder);
  });

  it("sorts by creation time when requested", () => {
    const result = filterAndSortDecks(decks, {
      filter: "all",
      query: "",
      sort: "created",
      userId: "user-ada",
    });

    expect(result.map(({ id }) => id)).toEqual(["deck-shared", "deck-owned"]);
  });
});
