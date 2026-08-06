import type { DeckDocumentV1 } from "@/domain/deck-document";
import type { Theme } from "@/domain/entities";

export type DeckGenerationInput = {
  title: string;
  prompt: string;
  pageCount: number;
  theme: Theme;
  coverAssetId?: string | null;
};

export type DeckGenerationResult = {
  document: DeckDocumentV1;
  guidanceVersion: string;
  generatorVersion: string;
};

export interface DeckGenerator {
  generate(input: DeckGenerationInput): Promise<DeckGenerationResult>;
}
