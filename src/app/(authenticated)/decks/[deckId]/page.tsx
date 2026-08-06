import type { Metadata } from "next";

import { DeckEditor } from "@/components/deck-editor/deck-editor";

export const metadata: Metadata = {
  title: "Editor",
};

export default async function DeckEditorPage({ params }: { params: Promise<{ deckId: string }> }) {
  const { deckId } = await params;
  return <DeckEditor deckId={deckId} />;
}
