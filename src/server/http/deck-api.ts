import { randomUUID } from "node:crypto";

import type { DeckDocumentV1 } from "@/domain/deck-document";
import type { DeckMetadata } from "@/domain/entities";
import { referencedAssetIds } from "@/features/deck-editor/rendering";
import type { DeckDetail, DeckSummary } from "@/features/decks/types";
import type { ServerContainer } from "@/server/container";
import { PermissionDeniedError } from "@/server/ports/errors";
import type { ActorContext } from "@/server/services/actor-context";
import type { DeckReadResult } from "@/server/services/deck-service";

export function createBlankDeckDocument(title: string): DeckDocumentV1 {
  return {
    schemaVersion: 1,
    pages: [
      {
        id: `page-${randomUUID()}`,
        template: "cover",
        eyebrow: "Untitled presentation",
        title,
        subtitle: "Add a clear point of view.",
        notes: "",
      },
    ],
  };
}

export async function summarizeDeck(
  container: ServerContainer,
  actor: ActorContext,
  deck: DeckMetadata,
): Promise<DeckSummary> {
  const access = await container.deckPermissionService.effectiveRole(actor, deck);
  if (!access) {
    throw new PermissionDeniedError("view", deck.id);
  }
  return { ...deck, access };
}

export async function summarizeDecks(
  container: ServerContainer,
  actor: ActorContext,
  decks: DeckMetadata[],
): Promise<DeckSummary[]> {
  return Promise.all(decks.map((deck) => summarizeDeck(container, actor, deck)));
}

export async function deckDetailData(
  container: ServerContainer,
  actor: ActorContext,
  result: DeckReadResult,
): Promise<DeckDetail> {
  const accessPromise = container.deckPermissionService.effectiveRole(actor, result.deck);
  const themePromise = result.deck.themeId
    ? container.storage.getThemeById(result.deck.themeId)
    : Promise.resolve(null);
  const assetsPromise = Promise.all(
    referencedAssetIds(result.revision.document).map((id) => container.storage.getAssetById(id)),
  );
  const [access, theme, assetCandidates] = await Promise.all([
    accessPromise,
    themePromise,
    assetsPromise,
  ]);
  if (!access) {
    throw new PermissionDeniedError("view", result.deck.id);
  }
  return {
    ...result,
    access,
    theme,
    assets: assetCandidates.filter((asset) => asset !== null),
  };
}

export async function requireOrganizationMembership(
  container: ServerContainer,
  actor: ActorContext,
  organizationId: string | null | undefined,
): Promise<void> {
  if (!organizationId) {
    return;
  }
  const membership = await container.storage.getOrganizationMembership(
    organizationId,
    actor.userId,
  );
  if (!membership) {
    throw new PermissionDeniedError("use", organizationId);
  }
}
