import type { DeckCollaboratorRole, DeckMetadata, OrganizationMembership } from "./entities";

export type DeckCapability = "view" | "present" | "export" | "edit" | "manage";
export type EffectiveDeckRole = DeckCollaboratorRole | null;

export type DeckPermissionFacts = {
  actor: { userId: string } | null;
  deck: Pick<DeckMetadata, "ownerId" | "organizationId" | "visibility">;
  collaboratorRole?: DeckCollaboratorRole | null;
  organizationRole?: OrganizationMembership["role"] | null;
};

export type DeckCapabilities = Readonly<Record<DeckCapability, boolean>>;

const NO_CAPABILITIES: DeckCapabilities = {
  view: false,
  present: false,
  export: false,
  edit: false,
  manage: false,
};

const VIEWER_CAPABILITIES: DeckCapabilities = {
  view: true,
  present: true,
  export: true,
  edit: false,
  manage: false,
};

const EDITOR_CAPABILITIES: DeckCapabilities = {
  ...VIEWER_CAPABILITIES,
  edit: true,
};

const OWNER_CAPABILITIES: DeckCapabilities = {
  ...EDITOR_CAPABILITIES,
  manage: true,
};

const ROLE_RANK: Record<DeckCollaboratorRole, number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

function strongerRole(left: EffectiveDeckRole, right: EffectiveDeckRole): EffectiveDeckRole {
  if (left === null) {
    return right;
  }
  if (right === null) {
    return left;
  }
  return ROLE_RANK[left] >= ROLE_RANK[right] ? left : right;
}

export function effectiveDeckRole(facts: DeckPermissionFacts): EffectiveDeckRole {
  if (!facts.actor) {
    return null;
  }

  if (facts.actor.userId === facts.deck.ownerId) {
    return "owner";
  }

  let role = facts.collaboratorRole ?? null;
  if (facts.deck.visibility !== "organization" || facts.deck.organizationId === null) {
    return role;
  }

  const organizationRole =
    facts.organizationRole === "owner" || facts.organizationRole === "admin" ? "owner" : "viewer";
  if (!facts.organizationRole) {
    return role;
  }
  role = strongerRole(role, organizationRole);
  return role;
}

export function capabilitiesForDeck(facts: DeckPermissionFacts): DeckCapabilities {
  const role = effectiveDeckRole(facts);
  if (role === "owner") {
    return OWNER_CAPABILITIES;
  }
  if (role === "editor") {
    return EDITOR_CAPABILITIES;
  }
  if (role === "viewer") {
    return VIEWER_CAPABILITIES;
  }
  return NO_CAPABILITIES;
}

export function canAccessDeck(facts: DeckPermissionFacts, capability: DeckCapability): boolean {
  return capabilitiesForDeck(facts)[capability];
}

export function canCreateDeck(actor: { userId: string } | null): boolean {
  return actor !== null;
}

export function canChangeCollaborator(input: {
  actorCanManage: boolean;
  currentRole: DeckCollaboratorRole | null;
  nextRole: DeckCollaboratorRole | null;
  ownerCount: number;
}): boolean {
  if (!input.actorCanManage) {
    return false;
  }

  const removesOwner = input.currentRole === "owner" && input.nextRole !== "owner";
  return !removesOwner || input.ownerCount > 1;
}
