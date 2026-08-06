import type { DeckSummary } from "./types";

export type DeckFilter = "all" | "mine" | "shared" | "organization" | "private";
export type DeckSort = "updated" | "created" | "title";

export type DeckListControls = {
  filter: DeckFilter;
  query: string;
  sort: DeckSort;
  userId: string;
};

export function filterAndSortDecks(
  decks: DeckSummary[],
  controls: DeckListControls,
): DeckSummary[] {
  const query = controls.query.trim().toLocaleLowerCase("en");

  return decks
    .filter((deck) => {
      if (controls.filter === "mine") {
        return deck.ownerId === controls.userId;
      }
      if (controls.filter === "shared") {
        return deck.ownerId !== controls.userId;
      }
      if (controls.filter === "organization") {
        return deck.visibility === "organization";
      }
      if (controls.filter === "private") {
        return deck.visibility === "private";
      }
      return true;
    })
    .filter((deck) => {
      if (!query) {
        return true;
      }
      return `${deck.title} ${deck.description ?? ""}`.toLocaleLowerCase("en").includes(query);
    })
    .toSorted((left, right) => {
      if (controls.sort === "title") {
        return left.title.localeCompare(right.title, "en");
      }
      if (controls.sort === "created") {
        return right.createdAt.localeCompare(left.createdAt);
      }
      return right.updatedAt.localeCompare(left.updatedAt);
    });
}
