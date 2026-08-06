import type {
  DeckCollaborator,
  DeckCollaboratorRole,
  DeckMetadata,
  DeckVisibility,
  User,
} from "@/domain/entities";
import type {
  DeckSharingState,
  SharingCollaborator,
  WorkspaceOrganization,
} from "@/features/decks/types";
import type { DeckCollaboratorRepository } from "@/server/ports/deck-collaborators";
import type { DeckRepository } from "@/server/ports/decks";
import {
  EntityNotFoundError,
  LastOwnerError,
  PermissionDeniedError,
  UserMustSignInError,
} from "@/server/ports/errors";
import type { OrganizationRepository } from "@/server/ports/organizations";
import type { UserRepository } from "@/server/ports/users";
import type { ActorContext } from "./actor-context";
import type { AnalyticsRecorder } from "./analytics-service";
import type { DeckPermissionService } from "./deck-permission-service";
import type { Clock } from "./deck-service";

export class SharingService {
  private readonly clock: Clock;

  constructor(
    private readonly repositories: {
      collaborators: DeckCollaboratorRepository;
      decks: DeckRepository;
      organizations: OrganizationRepository;
      users: UserRepository;
    },
    private readonly permissions: DeckPermissionService,
    private readonly analytics: AnalyticsRecorder,
    options: { clock?: Clock } = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
  }

  async getState(input: { actor: ActorContext; deckId: string }): Promise<DeckSharingState> {
    const deck = await this.requireDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "view");
    return this.buildState(input.actor, deck);
  }

  async setVisibility(input: {
    actor: ActorContext;
    deckId: string;
    visibility: DeckVisibility;
    organizationId?: string | null;
  }): Promise<DeckSharingState> {
    const deck = await this.requireDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "manage");

    const organizationId = input.visibility === "organization" ? input.organizationId : null;
    if (input.visibility === "organization") {
      if (!organizationId) {
        throw new RangeError("Organization visibility requires an organization");
      }
      const membership = await this.repositories.organizations.getOrganizationMembership(
        organizationId,
        input.actor.userId,
      );
      if (!membership) {
        throw new PermissionDeniedError("use", organizationId);
      }
    }

    const nextDeck: DeckMetadata = {
      ...deck,
      visibility: input.visibility,
      organizationId: organizationId ?? null,
    };
    if (!(await this.permissions.effectiveRole(input.actor, nextDeck))) {
      throw new PermissionDeniedError("retain_access", deck.id);
    }

    const updated = await this.repositories.decks.updateDeckSharing({
      deckId: deck.id,
      visibility: input.visibility,
      organizationId: organizationId ?? null,
      updatedAt: this.clock().toISOString(),
    });
    await this.analytics.record({
      actor: input.actor,
      organizationId: updated.organizationId ?? input.actor.organizationId ?? null,
      name: "sharing.changed",
      properties: {
        deckId: updated.id,
        change: "visibility",
        userId: null,
        role: null,
        visibility: updated.visibility,
        organizationId: updated.organizationId,
      },
    });
    return this.buildState(input.actor, updated);
  }

  async setCollaboratorByEmail(input: {
    actor: ActorContext;
    deckId: string;
    email: string;
    role: DeckCollaboratorRole;
  }): Promise<SharingCollaborator> {
    const deck = await this.requireDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "manage");
    const user = await this.repositories.users.getUserByEmail(input.email);
    if (!user) {
      throw new UserMustSignInError(input.email.trim().toLowerCase());
    }
    const current = await this.repositories.collaborators.getDeckCollaborator(deck.id, user.id);
    const currentRole = current?.role ?? (user.id === deck.ownerId ? "owner" : null);
    if (user.id === deck.ownerId && input.role !== "owner") {
      throw new LastOwnerError(deck.id);
    }
    await this.permissions.requireCanChangeCollaborator({
      actor: input.actor,
      deck,
      currentRole,
      nextRole: input.role,
    });

    const now = this.clock().toISOString();
    const collaborator = await this.repositories.collaborators.upsertDeckCollaborator({
      deckId: deck.id,
      userId: user.id,
      role: input.role,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    });
    await this.recordCollaboratorChange({
      actor: input.actor,
      deck,
      collaborator,
      change: current ? "collaborator.role_changed" : "collaborator.added",
    });
    return this.enrichCollaborator(deck, collaborator, user);
  }

  async removeCollaborator(input: {
    actor: ActorContext;
    deckId: string;
    userId: string;
  }): Promise<boolean> {
    const deck = await this.requireDeck(input.deckId);
    await this.permissions.requireCapability(input.actor, deck, "manage");
    const current = await this.repositories.collaborators.getDeckCollaborator(
      deck.id,
      input.userId,
    );
    const currentRole = current?.role ?? (input.userId === deck.ownerId ? "owner" : null);
    if (input.userId === deck.ownerId) {
      throw new LastOwnerError(deck.id);
    }
    await this.permissions.requireCanChangeCollaborator({
      actor: input.actor,
      deck,
      currentRole,
      nextRole: null,
    });
    const removed = await this.repositories.collaborators.deleteDeckCollaborator(
      deck.id,
      input.userId,
    );
    if (removed) {
      await this.analytics.record({
        actor: input.actor,
        organizationId: deck.organizationId ?? input.actor.organizationId ?? null,
        name: "sharing.changed",
        properties: {
          deckId: deck.id,
          change: "collaborator.removed",
          userId: input.userId,
          role: null,
          visibility: deck.visibility,
          organizationId: deck.organizationId,
        },
      });
    }
    return removed;
  }

  private async requireDeck(deckId: string): Promise<DeckMetadata> {
    const deck = await this.repositories.decks.getDeckById(deckId);
    if (!deck) {
      throw new EntityNotFoundError("Deck", deckId);
    }
    return deck;
  }

  private async buildState(actor: ActorContext, deck: DeckMetadata): Promise<DeckSharingState> {
    const [access, capabilities, organizations, collaborators] = await Promise.all([
      this.permissions.effectiveRole(actor, deck),
      this.permissions.capabilities(actor, deck),
      this.repositories.organizations.listOrganizationsForUser(actor.userId),
      this.repositories.collaborators.listDeckCollaborators(deck.id),
    ]);
    if (!access) {
      throw new PermissionDeniedError("view", deck.id);
    }

    const byUserId = new Map(
      collaborators.map((collaborator) => [collaborator.userId, collaborator]),
    );
    if (!byUserId.has(deck.ownerId)) {
      byUserId.set(deck.ownerId, {
        deckId: deck.id,
        userId: deck.ownerId,
        role: "owner",
        createdAt: deck.createdAt,
        updatedAt: deck.updatedAt,
      });
    }
    const enriched = await Promise.all(
      [...byUserId.values()].map(async (collaborator) => {
        const user = await this.repositories.users.getUserById(collaborator.userId);
        if (!user) {
          throw new EntityNotFoundError("User", collaborator.userId);
        }
        return this.enrichCollaborator(deck, collaborator, user);
      }),
    );

    return {
      deckId: deck.id,
      visibility: deck.visibility,
      organizationId: deck.organizationId,
      access,
      capabilities,
      organizations: organizations.map(
        ({ id, name, slug }): WorkspaceOrganization => ({ id, name, slug }),
      ),
      collaborators: enriched.toSorted(
        (left, right) =>
          Number(right.isPrimaryOwner) - Number(left.isPrimaryOwner) ||
          left.name.localeCompare(right.name) ||
          left.userId.localeCompare(right.userId),
      ),
    };
  }

  private enrichCollaborator(
    deck: DeckMetadata,
    collaborator: DeckCollaborator,
    user: User,
  ): SharingCollaborator {
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.id === deck.ownerId ? "owner" : collaborator.role,
      isPrimaryOwner: user.id === deck.ownerId,
      createdAt: collaborator.createdAt,
      updatedAt: collaborator.updatedAt,
    };
  }

  private async recordCollaboratorChange(input: {
    actor: ActorContext;
    deck: DeckMetadata;
    collaborator: DeckCollaborator;
    change: "collaborator.added" | "collaborator.role_changed";
  }): Promise<void> {
    await this.analytics.record({
      actor: input.actor,
      organizationId: input.deck.organizationId ?? input.actor.organizationId ?? null,
      name: "sharing.changed",
      properties: {
        deckId: input.deck.id,
        change: input.change,
        userId: input.collaborator.userId,
        role: input.collaborator.role,
        visibility: input.deck.visibility,
        organizationId: input.deck.organizationId,
      },
    });
  }
}
