import type { Metadata } from "next";

import { DeckDashboard } from "@/components/deck-dashboard";
import { getServerContainer } from "@/server/container";
import { summarizeDecks } from "@/server/http/deck-api";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Decks",
};

export default async function DecksPage() {
  const { actor, organizations } = await getWorkspaceContext();
  const container = getServerContainer();
  const decks = await container.deckService.listDecks({ actor });
  const accessibleDecks = await summarizeDecks(container, actor, decks);

  return (
    <DeckDashboard
      initialDecks={accessibleDecks}
      organizations={organizations}
      userId={actor.userId}
    />
  );
}
