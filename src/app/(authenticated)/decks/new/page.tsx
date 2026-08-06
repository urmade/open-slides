import type { Metadata } from "next";

import { GenerateDeckForm } from "@/components/generate-deck-form";
import { getServerContainer } from "@/server/container";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Generate deck",
};

export default async function NewDeckPage() {
  const { actor, organizations } = await getWorkspaceContext();
  const container = getServerContainer();
  const [themes, assets] = await Promise.all([
    container.libraryService.listThemes({ actor }),
    container.libraryService.listAssets({ actor }),
  ]);

  return <GenerateDeckForm themes={themes} assets={assets} organizations={organizations} />;
}
