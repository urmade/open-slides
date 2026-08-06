export const GENERATION_GUIDANCE_VERSION = "structured-deck-v1";

export const STRUCTURED_DECK_GUIDANCE = {
  version: GENERATION_GUIDANCE_VERSION,
  constraints: [
    "Return an editable DeckDocumentV1, never rendered HTML or an image.",
    "Open with a cover and end with a closing page.",
    "Use concise slide titles and preserve the source prompt's point of view.",
    "Choose section, bullets, cards, two-column, and quote templates by content shape.",
    "Keep bullets and cards short enough to fit a 1920 by 1080 canvas.",
    "Reference only asset identifiers supplied by the caller.",
  ],
} as const;
