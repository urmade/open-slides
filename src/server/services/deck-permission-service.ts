import {
  canAccessDeck,
  canChangeCollaborator,
  canCreateDeck,
  capabilitiesForDeck,
  type DeckCapabilities,
  type DeckCapability,
  type DeckPermissionFacts,
  type EffectiveDeckRole,
  effectiveDeckRole,
} from "@/domain/deck-permissions";
import type { DeckCollaboratorRole, DeckMetadata } from "@/domain/entities";
import type { DeckCollaboratorRepository } from "@/server/ports/deck-collaborators";
import { LastOwnerError, PermissionDeniedError } from "@/server/ports/errors";
import type { OrganizationRepository } from "@/server/ports/organizations";

import type { ActorContext } from "./actor-context";

export type DeckPermissionRepositories = {
  collaborators: DeckCollaboratorRepository;
  organizations: OrganizationRepository;
};

export class DeckPermissionService {
  private readonly collaborators: DeckCollaboratorRepository;
  private readonly organizations: OrganizationRepository;

  constructor(repositories: DeckPermissionRepositories) {
    this.collaborators = repositories.collaborators;
    this.organizations = repositories.organizations;
  }

  private async factsFor(
    actor: ActorContext | null,
    deck: DeckMetadata,
  ): Promise<DeckPermissionFacts> {
    if (!actor) {
      return { actor: null, deck };
    }

    const collaboratorPromise = this.collaborators.getDeckCollaborator(deck.id, actor.userId);
    const membershipPromise =
      deck.organizationId === null
        ? Promise.resolve(null)
        : this.organizations.getOrganizationMembership(deck.organizationId, actor.userId);
    const [collaborator, membership] = await Promise.all([collaboratorPromise, membershipPromise]);

    return {
      actor,
      deck,
      collaboratorRole: collaborator?.role,
      organizationRole: membership?.role,
    };
  }

  async effectiveRole(actor: ActorContext | null, deck: DeckMetadata): Promise<EffectiveDeckRole> {
    return effectiveDeckRole(await this.factsFor(actor, deck));
  }

  async capabilities(actor: ActorContext | null, deck: DeckMetadata): Promise<DeckCapabilities> {
    return capabilitiesForDeck(await this.factsFor(actor, deck));
  }

  async can(
    actor: ActorContext | null,
    deck: DeckMetadata,
    capability: DeckCapability,
  ): Promise<boolean> {
    return canAccessDeck(await this.factsFor(actor, deck), capability);
  }

  requireCanCreate(actor: ActorContext | null): void {
    if (!canCreateDeck(actor)) {
      throw new PermissionDeniedError("create", "deck");
    }
  }

  async requireCapability(
    actor: ActorContext | null,
    deck: DeckMetadata,
    capability: DeckCapability,
  ): Promise<void> {
    if (!(await this.can(actor, deck, capability))) {
      throw new PermissionDeniedError(capability, deck.id);
    }
  }

  async filterAccessibleDecks(
    actor: ActorContext | null,
    decks: DeckMetadata[],
  ): Promise<DeckMetadata[]> {
    const decisions = await Promise.all(decks.map((deck) => this.can(actor, deck, "view")));
    return decks.filter((_deck, index) => decisions[index]);
  }

  async requireCanChangeCollaborator(input: {
    actor: ActorContext | null;
    deck: DeckMetadata;
    currentRole: DeckCollaboratorRole | null;
    nextRole: DeckCollaboratorRole | null;
  }): Promise<void> {
    const [actorCanManage, collaborators] = await Promise.all([
      this.can(input.actor, input.deck, "manage"),
      this.collaborators.listDeckCollaborators(input.deck.id),
    ]);
    const ownerCount = new Set([
      input.deck.ownerId,
      ...collaborators
        .filter((collaborator) => collaborator.role === "owner")
        .map((collaborator) => collaborator.userId),
    ]).size;

    if (!actorCanManage) {
      throw new PermissionDeniedError("manage", input.deck.id);
    }
    if (
      !canChangeCollaborator({
        actorCanManage,
        currentRole: input.currentRole,
        nextRole: input.nextRole,
        ownerCount,
      })
    ) {
      if (input.currentRole === "owner" && input.nextRole !== "owner" && ownerCount <= 1) {
        throw new LastOwnerError(input.deck.id);
      }
      throw new PermissionDeniedError("manage", input.deck.id);
    }
  }
}
