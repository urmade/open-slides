import { randomUUID } from "node:crypto";

import type { DeckDocumentV1 } from "@/domain/deck-document";
import { parseDeckDocument } from "@/domain/deck-document-migrations";
import type {
  DeckCollaborator,
  DeckCollaboratorRole,
  DeckMetadata,
  DeckRevision,
  DeckVisibility,
} from "@/domain/entities";
import type { DeckCollaboratorRepository } from "@/server/ports/deck-collaborators";
import type {
  DeckListFilter,
  DeckMetadataPatch,
  DeckRepository,
  DeckWriteResult,
} from "@/server/ports/decks";
import { EntityNotFoundError } from "@/server/ports/errors";

import type { ActorContext } from "./actor-context";
import type { AnalyticsRecorder } from "./analytics-service";
import type { DeckPermissionService } from "./deck-permission-service";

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
  source?: "blank" | "duplicate" | "generated";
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
  private readonly collaborators: DeckCollaboratorRepository;
  private readonly permissions: DeckPermissionService;
  private readonly clock: Clock;
  private readonly createId: DeckIdFactory;
  private readonly analytics?: AnalyticsRecorder;

  constructor(
    repositories: {
      decks: DeckRepository;
      collaborators: DeckCollaboratorRepository;
    },
    permissions: DeckPermissionService,
    options: { analytics?: AnalyticsRecorder; clock?: Clock; idFactory?: DeckIdFactory } = {},
  ) {
    this.decks = repositories.decks;
    this.collaborators = repositories.collaborators;
    this.permissions = permissions;
    this.clock = options.clock ?? (() => new Date());
    this.createId = options.idFactory ?? defaultIdFactory;
    this.analytics = options.analytics;
  }

  async createDeck(input: CreateDeckInput): Promise<DeckWriteResult> {
    this.permissions.requireCanCreate(input.actor);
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

    const result = await this.decks.createDeck(deck, revision);
    await this.analytics?.record({
      actor: input.actor,
      organizationId: deck.organizationId ?? input.actor.organizationId ?? null,
      name: "deck.created",
      properties: {
        deckId,
        source: input.source ?? "blank",
        slideCount: document.pages.length,
      },
    });
    if (deck.themeId) {
      await this.analytics?.record({
        actor: input.actor,
        organizationId: deck.organizationId ?? input.actor.organizationId ?? null,
        name: "theme.applied",
        properties: {
          deckId,
          themeId: deck.themeId,
          previousThemeId: null,
        },
      });
    }
    return result;
  }

  async listDecks(input: {
    actor: ActorContext;
    filter?: DeckListFilter;
  }): Promise<DeckMetadata[]> {
    const candidates = await this.decks.listDecks(input.filter);
    return this.permissions.filterAccessibleDecks(input.actor, candidates);
  }

  async readDeck(input: {
    actor: ActorContext;
    deckId: string;
    revision?: number;
  }): Promise<DeckReadResult> {
    const deck = await this.decks.getDeckById(input.deckId);
    if (!deck) {
      throw new EntityNotFoundError("Deck", input.deckId);
    }
    await this.permissions.requireCapability(input.actor, deck, "view");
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
    const deck = await this.getDeck(input.deckId);
    const changesAccessBoundary =
      input.metadata?.visibility !== undefined || input.metadata?.organizationId !== undefined;
    await this.permissions.requireCapability(
      input.actor,
      deck,
      changesAccessBoundary ? "manage" : "edit",
    );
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

    const result = await this.decks.appendDeckRevision({
      deckId: input.deckId,
      expectedRevision: input.expectedRevision,
      revision,
      patch,
    });
    await this.analytics?.record({
      actor: input.actor,
      organizationId: result.deck.organizationId ?? input.actor.organizationId ?? null,
      name: "deck.edited",
      properties: {
        deckId: result.deck.id,
        revision: result.deck.currentRevision,
      },
    });
    if (metadata?.visibility !== undefined || metadata?.organizationId !== undefined) {
      await this.analytics?.record({
        actor: input.actor,
        organizationId: result.deck.organizationId ?? input.actor.organizationId ?? null,
        name: "sharing.changed",
        properties: {
          deckId: result.deck.id,
          change: "visibility",
          userId: null,
          role: null,
          visibility: result.deck.visibility,
          organizationId: result.deck.organizationId,
        },
      });
    }
    if (metadata?.themeId && metadata.themeId !== deck.themeId) {
      await this.analytics?.record({
        actor: input.actor,
        organizationId: result.deck.organizationId ?? input.actor.organizationId ?? null,
        name: "theme.applied",
        properties: {
          deckId: result.deck.id,
          themeId: metadata.themeId,
          previousThemeId: deck.themeId,
        },
      });
    }
    return result;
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
      source: "duplicate",
    });
  }

  async deleteDeck(input: {
    actor: ActorContext;
    deckId: string;
    expectedRevision: number;
  }): Promise<DeckMetadata> {
    assertExpectedRevision(input.expectedRevision);
    const deck = await this.getDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "manage");
    const deleted = await this.decks.softDeleteDeck({
      deckId: input.deckId,
      expectedRevision: input.expectedRevision,
      deletedAt: this.clock().toISOString(),
    });
    await this.analytics?.record({
      actor: input.actor,
      organizationId: deleted.organizationId ?? input.actor.organizationId ?? null,
      name: "deck.deleted",
      properties: { deckId: deleted.id },
    });
    return deleted;
  }

  async listCollaborators(input: {
    actor: ActorContext;
    deckId: string;
  }): Promise<DeckCollaborator[]> {
    const deck = await this.getDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "manage");
    return this.collaborators.listDeckCollaborators(input.deckId);
  }

  async setCollaboratorRole(input: {
    actor: ActorContext;
    deckId: string;
    userId: string;
    role: DeckCollaboratorRole;
  }): Promise<DeckCollaborator> {
    const deck = await this.getDeck(input.deckId);
    const current = await this.collaborators.getDeckCollaborator(input.deckId, input.userId);
    await this.permissions.requireCanChangeCollaborator({
      actor: input.actor,
      deck,
      currentRole: current?.role ?? null,
      nextRole: input.role,
    });

    const now = this.clock().toISOString();
    return this.collaborators.upsertDeckCollaborator({
      deckId: input.deckId,
      userId: input.userId,
      role: input.role,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    });
  }

  async removeCollaborator(input: {
    actor: ActorContext;
    deckId: string;
    userId: string;
  }): Promise<boolean> {
    const deck = await this.getDeck(input.deckId);
    const current = await this.collaborators.getDeckCollaborator(input.deckId, input.userId);
    await this.permissions.requireCanChangeCollaborator({
      actor: input.actor,
      deck,
      currentRole: current?.role ?? null,
      nextRole: null,
    });
    return this.collaborators.deleteDeckCollaborator(input.deckId, input.userId);
  }

  private async getDeck(deckId: string): Promise<DeckMetadata> {
    const deck = await this.decks.getDeckById(deckId);
    if (!deck) {
      throw new EntityNotFoundError("Deck", deckId);
    }
    return deck;
  }
}
