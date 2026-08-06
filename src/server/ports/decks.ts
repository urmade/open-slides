import type { DeckMetadata, DeckRevision, DeckVisibility } from "@/domain/entities";

export type DeckListFilter = {
  ownerId?: string;
  organizationId?: string;
  includeDeleted?: boolean;
};

export type DeckMetadataPatch = {
  title?: string;
  description?: string | null;
  organizationId?: string | null;
  visibility?: DeckVisibility;
  themeId?: string | null;
  updatedAt: string;
};

export type DeckWriteResult = {
  deck: DeckMetadata;
  revision: DeckRevision;
};

export interface DeckRepository {
  createDeck(deck: DeckMetadata, initialRevision: DeckRevision): Promise<DeckWriteResult>;
  listDecks(filter?: DeckListFilter): Promise<DeckMetadata[]>;
  getDeckById(id: string, options?: { includeDeleted?: boolean }): Promise<DeckMetadata | null>;
  getDeckRevision(deckId: string, revision?: number): Promise<DeckRevision | null>;
  listDeckRevisions(deckId: string): Promise<DeckRevision[]>;
  appendDeckRevision(input: {
    deckId: string;
    expectedRevision: number;
    revision: DeckRevision;
    patch: DeckMetadataPatch;
  }): Promise<DeckWriteResult>;
  updateDeckSharing(input: {
    deckId: string;
    visibility: DeckVisibility;
    organizationId: string | null;
    updatedAt: string;
  }): Promise<DeckMetadata>;
  softDeleteDeck(input: {
    deckId: string;
    expectedRevision: number;
    deletedAt: string;
  }): Promise<DeckMetadata>;
}
