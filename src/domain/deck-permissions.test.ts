import { describe, expect, it } from "vitest";

import {
  canChangeCollaborator,
  capabilitiesForDeck,
  type DeckPermissionFacts,
  effectiveDeckRole,
} from "./deck-permissions";

const privateDeck = {
  ownerId: "owner",
  organizationId: "org",
  visibility: "private",
} as const;

const organizationDeck = {
  ownerId: "owner",
  organizationId: "org",
  visibility: "organization",
} as const;

const capabilities = {
  none: { view: false, present: false, export: false, edit: false, manage: false },
  viewer: { view: true, present: true, export: true, edit: false, manage: false },
  editor: { view: true, present: true, export: true, edit: true, manage: false },
  owner: { view: true, present: true, export: true, edit: true, manage: true },
} as const;

describe("deck permission matrix", () => {
  it.each<{
    scenario: string;
    facts: DeckPermissionFacts;
    role: "viewer" | "editor" | "owner" | null;
    expected: (typeof capabilities)[keyof typeof capabilities];
  }>([
    {
      scenario: "unauthenticated private deck",
      facts: { actor: null, deck: privateDeck },
      role: null,
      expected: capabilities.none,
    },
    {
      scenario: "unknown private user",
      facts: { actor: { userId: "unknown" }, deck: privateDeck },
      role: null,
      expected: capabilities.none,
    },
    {
      scenario: "private deck owner",
      facts: { actor: { userId: "owner" }, deck: privateDeck },
      role: "owner",
      expected: capabilities.owner,
    },
    {
      scenario: "private explicit owner",
      facts: {
        actor: { userId: "collaborator" },
        collaboratorRole: "owner",
        deck: privateDeck,
      },
      role: "owner",
      expected: capabilities.owner,
    },
    {
      scenario: "private editor",
      facts: {
        actor: { userId: "collaborator" },
        collaboratorRole: "editor",
        deck: privateDeck,
      },
      role: "editor",
      expected: capabilities.editor,
    },
    {
      scenario: "private viewer",
      facts: {
        actor: { userId: "collaborator" },
        collaboratorRole: "viewer",
        deck: privateDeck,
      },
      role: "viewer",
      expected: capabilities.viewer,
    },
    {
      scenario: "private organization admin without explicit access",
      facts: {
        actor: { userId: "admin" },
        deck: privateDeck,
        organizationRole: "admin",
      },
      role: null,
      expected: capabilities.none,
    },
    {
      scenario: "private organization member without explicit access",
      facts: {
        actor: { userId: "member" },
        deck: privateDeck,
        organizationRole: "member",
      },
      role: null,
      expected: capabilities.none,
    },
    {
      scenario: "unauthenticated organization deck",
      facts: { actor: null, deck: organizationDeck },
      role: null,
      expected: capabilities.none,
    },
    {
      scenario: "unknown organization user",
      facts: { actor: { userId: "unknown" }, deck: organizationDeck },
      role: null,
      expected: capabilities.none,
    },
    {
      scenario: "organization deck owner",
      facts: { actor: { userId: "owner" }, deck: organizationDeck },
      role: "owner",
      expected: capabilities.owner,
    },
    {
      scenario: "organization owner",
      facts: {
        actor: { userId: "org-owner" },
        deck: organizationDeck,
        organizationRole: "owner",
      },
      role: "owner",
      expected: capabilities.owner,
    },
    {
      scenario: "organization admin",
      facts: {
        actor: { userId: "admin" },
        deck: organizationDeck,
        organizationRole: "admin",
      },
      role: "owner",
      expected: capabilities.owner,
    },
    {
      scenario: "organization member",
      facts: {
        actor: { userId: "member" },
        deck: organizationDeck,
        organizationRole: "member",
      },
      role: "viewer",
      expected: capabilities.viewer,
    },
    {
      scenario: "organization member with explicit editor access",
      facts: {
        actor: { userId: "member-editor" },
        collaboratorRole: "editor",
        deck: organizationDeck,
        organizationRole: "member",
      },
      role: "editor",
      expected: capabilities.editor,
    },
    {
      scenario: "organization admin cannot be downgraded by explicit viewer role",
      facts: {
        actor: { userId: "admin" },
        collaboratorRole: "viewer",
        deck: organizationDeck,
        organizationRole: "admin",
      },
      role: "owner",
      expected: capabilities.owner,
    },
    {
      scenario: "non-member explicit viewer",
      facts: {
        actor: { userId: "external-viewer" },
        collaboratorRole: "viewer",
        deck: organizationDeck,
      },
      role: "viewer",
      expected: capabilities.viewer,
    },
  ])("$scenario", ({ facts, role, expected }) => {
    expect(effectiveDeckRole(facts)).toBe(role);
    expect(capabilitiesForDeck(facts)).toEqual(expected);
  });

  it("prevents demoting or removing the final collaborator owner", () => {
    expect(
      canChangeCollaborator({
        actorCanManage: true,
        currentRole: "owner",
        nextRole: "editor",
        ownerCount: 1,
      }),
    ).toBe(false);
    expect(
      canChangeCollaborator({
        actorCanManage: true,
        currentRole: "owner",
        nextRole: null,
        ownerCount: 1,
      }),
    ).toBe(false);
    expect(
      canChangeCollaborator({
        actorCanManage: true,
        currentRole: "owner",
        nextRole: "viewer",
        ownerCount: 2,
      }),
    ).toBe(true);
    expect(
      canChangeCollaborator({
        actorCanManage: false,
        currentRole: "viewer",
        nextRole: "editor",
        ownerCount: 2,
      }),
    ).toBe(false);
  });
});
