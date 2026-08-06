import type { Metadata } from "next";

import { DeckDashboard } from "@/components/deck-dashboard";
import { toRenderAssets } from "@/features/deck-editor/rendering";
import type { DeckPreview } from "@/features/decks/types";
import { getServerContainer } from "@/server/container";
import { deckDetailData, summarizeDecks } from "@/server/http/deck-api";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Decks",
};

export default async function DecksPage() {
  const { actor, organizations } = await getWorkspaceContext();
  const container = getServerContainer();
  const decks = await container.deckService.listDecks({ actor });
  const accessibleDecks = await summarizeDecks(container, actor, decks);
  const details = await Promise.all(
    accessibleDecks.map(async (deck) =>
      deckDetailData(
        container,
        actor,
        await container.deckService.readDeck({ actor, deckId: deck.id }),
      ),
    ),
  );
  const previews = Object.fromEntries(
    details.map((detail): [string, DeckPreview] => [
      detail.deck.id,
      {
        page: detail.revision.document.pages[0],
        tokens: detail.theme?.tokens ?? null,
        assets: toRenderAssets(detail.assets),
      },
    ]),
  );

  return (
    <DeckDashboard
      initialDecks={accessibleDecks}
      organizations={organizations}
      userId={actor.userId}
      previews={previews}
    />
  );
}
