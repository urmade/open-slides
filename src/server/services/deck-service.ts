import { randomUUID } from "node:crypto";

import type { DeckDocumentV1 } from "@/domain/deck-document";
import { parseDeckDocument } from "@/domain/deck-document-migrations";
import type { DeckMetadata, DeckRevision, DeckVisibility } from "@/domain/entities";
import type {
  DeckListFilter,
  DeckMetadataPatch,
  DeckRepository,
  DeckWriteResult,
} from "@/server/ports/decks";
import { EntityNotFoundError } from "@/server/ports/errors";

import type { ActorContext } from "./actor-context";

export type DeckEntityKind = "deck" | "revision" | "page";
export type DeckIdFactory = (kind: DeckEntityKind) => string;
export type Clock = () => Date;

export type CreateDeckInput = {
  actor: ActorContext;
  title: string;
  description?: string | null;
  visibility: DeckVisibility;
  organizationId?: string | null;
  themeId?: string | null;
  document: unknown;
  message?: string | null;
};

export type AppendDeckRevisionInput = {
  actor: ActorContext;
  deckId: string;
  expectedRevision: number;
  document: unknown;
  message?: string | null;
  metadata?: {
    title?: string;
    description?: string | null;
    visibility?: DeckVisibility;
    organizationId?: string | null;
    themeId?: string | null;
  };
};

export type DeckReadResult = {
  deck: DeckMetadata;
  revision: DeckRevision;
};

function defaultIdFactory(kind: DeckEntityKind): string {
  return `${kind}-${randomUUID()}`;
}

function nullableText(value: string | null | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function assertExpectedRevision(value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError("expectedRevision must be a positive integer");
  }
}

export class DeckService {
  private readonly decks: DeckRepository;
  private readonly clock: Clock;
  private readonly createId: DeckIdFactory;

  constructor(decks: DeckRepository, options: { clock?: Clock; idFactory?: DeckIdFactory } = {}) {
    this.decks = decks;
    this.clock = options.clock ?? (() => new Date());
    this.createId = options.idFactory ?? defaultIdFactory;
  }

  async createDeck(input: CreateDeckInput): Promise<DeckWriteResult> {
    const now = this.clock().toISOString();
    const deckId = this.createId("deck");
    const document = parseDeckDocument(input.document);
    const deck: DeckMetadata = {
      id: deckId,
      ownerId: input.actor.userId,
      organizationId: input.organizationId ?? null,
      title: input.title.trim(),
      description: nullableText(input.description),
      visibility: input.visibility,
      themeId: input.themeId ?? null,
      currentRevision: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const revision: DeckRevision = {
      id: this.createId("revision"),
      deckId,
      revision: 1,
      document,
      createdBy: input.actor.userId,
      createdAt: now,
      message: nullableText(input.message),
    };

    return this.decks.createDeck(deck, revision);
  }

  async listDecks(input: {
    actor: ActorContext;
    filter?: DeckListFilter;
  }): Promise<DeckMetadata[]> {
    void input.actor;
    return this.decks.listDecks(input.filter);
  }

  async readDeck(input: {
    actor: ActorContext;
    deckId: string;
    revision?: number;
  }): Promise<DeckReadResult> {
    void input.actor;
    const deck = await this.decks.getDeckById(input.deckId);
    if (!deck) {
      throw new EntityNotFoundError("Deck", input.deckId);
    }
    const revision = await this.decks.getDeckRevision(input.deckId, input.revision);
    if (!revision) {
      throw new EntityNotFoundError(
        "DeckRevision",
        `${input.deckId}:${input.revision ?? deck.currentRevision}`,
      );
    }
    return { deck, revision };
  }

  async updateDeck(input: AppendDeckRevisionInput): Promise<DeckWriteResult> {
    return this.writeRevision(input);
  }

  async appendRevision(input: AppendDeckRevisionInput): Promise<DeckWriteResult> {
    return this.writeRevision(input);
  }

  private async writeRevision(input: AppendDeckRevisionInput): Promise<DeckWriteResult> {
    assertExpectedRevision(input.expectedRevision);
    const now = this.clock().toISOString();
    const document = parseDeckDocument(input.document);
    const revision: DeckRevision = {
      id: this.createId("revision"),
      deckId: input.deckId,
      revision: input.expectedRevision + 1,
      document,
      createdBy: input.actor.userId,
      createdAt: now,
      message: nullableText(input.message),
    };
    const metadata = input.metadata;
    const patch: DeckMetadataPatch = {
      updatedAt: now,
      title: metadata?.title?.trim(),
      description:
        metadata?.description === undefined ? undefined : nullableText(metadata.description),
      visibility: metadata?.visibility,
      organizationId: metadata?.organizationId,
      themeId: metadata?.themeId,
    };

    return this.decks.appendDeckRevision({
      deckId: input.deckId,
      expectedRevision: input.expectedRevision,
      revision,
      patch,
    });
  }

  async duplicateDeck(input: {
    actor: ActorContext;
    deckId: string;
    title?: string;
  }): Promise<DeckWriteResult> {
    const source = await this.readDeck({
      actor: input.actor,
      deckId: input.deckId,
    });
    const document: DeckDocumentV1 = {
      ...source.revision.document,
      pages: source.revision.document.pages.map((page) => ({
        ...page,
        id: this.createId("page"),
      })),
    };

    return this.createDeck({
      actor: input.actor,
      title: input.title?.trim() || `${source.deck.title} (Copy)`,
      description: source.deck.description,
      visibility: source.deck.visibility,
      organizationId: source.deck.organizationId,
      themeId: source.deck.themeId,
      document,
      message: `Duplicated from ${source.deck.id}`,
    });
  }

  async deleteDeck(input: {
    actor: ActorContext;
    deckId: string;
    expectedRevision: number;
  }): Promise<DeckMetadata> {
    void input.actor;
    assertExpectedRevision(input.expectedRevision);
    return this.decks.softDeleteDeck({
      deckId: input.deckId,
      expectedRevision: input.expectedRevision,
      deletedAt: this.clock().toISOString(),
    });
  }
}
