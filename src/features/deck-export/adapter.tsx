import type { ComponentType } from "react";
import { StructuredSlide } from "@/components/deck-editor/structured-slide";
import { type DeckDocumentV1, DeckDocumentV1Schema, type DeckPage } from "@/domain/deck-document";
import { type Asset, AssetSchema, type Theme, ThemeSchema } from "@/domain/entities";
import { DEFAULT_DESIGN_TOKENS, toRenderAssets } from "@/features/deck-editor/rendering";

import type { TrustedSlideModule } from "./types";

export type DocumentToSlideModuleInput = {
  document: DeckDocumentV1;
  title: string;
  theme: Theme | null;
  assets: Asset[];
};

function trustedPageComponent(input: {
  page: DeckPage;
  index: number;
  total: number;
  design: TrustedSlideModule["design"];
  assets: ReturnType<typeof toRenderAssets>;
}): ComponentType {
  const TrustedPage = () => (
    <StructuredSlide
      page={input.page}
      tokens={input.design}
      assets={input.assets}
      pageNumber={input.index + 1}
      pageCount={input.total}
    />
  );
  TrustedPage.displayName = `TrustedSlidePage_${input.page.id}`;
  return TrustedPage;
}

export function documentToSlideModule(input: DocumentToSlideModuleInput): TrustedSlideModule {
  const document = DeckDocumentV1Schema.parse(input.document);
  const theme = input.theme === null ? null : ThemeSchema.parse(input.theme);
  const assets = input.assets.map((asset) => AssetSchema.parse(asset));
  const design = theme?.tokens ?? DEFAULT_DESIGN_TOKENS;
  const renderAssets = toRenderAssets(assets);

  return {
    title: input.title.trim() || "Presentation",
    design,
    notes: document.pages.map((page) => page.notes || undefined),
    pages: document.pages.map((page, index) =>
      trustedPageComponent({
        page,
        index,
        total: document.pages.length,
        design,
        assets: renderAssets,
      }),
    ),
  };
}
