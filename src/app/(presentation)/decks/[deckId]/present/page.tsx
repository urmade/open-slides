import { PassportIdentityError } from "@vercel/passport";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DeckPlayer } from "@/components/deck-editor/deck-player";
import { AuthenticationRequiredError, InvalidIdentityError } from "@/server/services/auth-service";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Present",
};

export default async function PresentDeckPage({ params }: { params: Promise<{ deckId: string }> }) {
  try {
    await getWorkspaceContext();
  } catch (error) {
    if (
      error instanceof AuthenticationRequiredError ||
      error instanceof InvalidIdentityError ||
      error instanceof PassportIdentityError
    ) {
      redirect("/access-required");
    }
    throw error;
  }

  const { deckId } = await params;
  return <DeckPlayer deckId={deckId} />;
}
