import type { DeckDocumentV1 } from "@/domain/deck-document";
import type { DesignSystemTokens } from "@/domain/design-system";
import type { Asset } from "@/domain/entities";

export const SLIDE_WIDTH = 1920;
export const SLIDE_HEIGHT = 1080;

export const DEFAULT_DESIGN_TOKENS: DesignSystemTokens = {
  palette: {
    bg: "#F7F5F0",
    text: "#1A1814",
    accent: "#ED6A2D",
  },
  fonts: {
    display: 'Georgia, "Times New Roman", serif',
    body: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  typeScale: {
    hero: 168,
    body: 36,
  },
  radius: 12,
};

export type RenderAsset = Pick<
  Asset,
  "id" | "altText" | "fileName" | "mediaType" | "storageKey"
> & {
  src?: string;
};

function usableAssetSource(storageKey: string): string | undefined {
  if (
    storageKey.startsWith("/") ||
    storageKey.startsWith("https://") ||
    storageKey.startsWith("http://") ||
    storageKey.startsWith("data:") ||
    storageKey.startsWith("blob:")
  ) {
    return storageKey;
  }
  return undefined;
}

export function toRenderAssets(assets: Asset[]): RenderAsset[] {
  return assets.map((asset) => ({
    id: asset.id,
    altText: asset.altText,
    fileName: asset.fileName,
    mediaType: asset.mediaType,
    storageKey: asset.storageKey,
    src: usableAssetSource(asset.storageKey),
  }));
}

export function renderAssetMap(assets: RenderAsset[]): ReadonlyMap<string, RenderAsset> {
  return new Map(assets.map((asset) => [asset.id, asset]));
}

export function referencedAssetIds(document: DeckDocumentV1): string[] {
  const ids = new Set<string>();
  for (const page of document.pages) {
    if (page.template === "cover" && page.backgroundAssetId) {
      ids.add(page.backgroundAssetId);
    } else if (page.template === "image-focus") {
      ids.add(page.assetId);
    } else if (page.template === "cards") {
      for (const card of page.cards) {
        if (card.assetId) {
          ids.add(card.assetId);
        }
      }
    }
  }
  return [...ids];
}
