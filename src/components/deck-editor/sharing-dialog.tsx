"use client";

import { Building2, LockKeyhole, Share2, Trash2, UserRound, X } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import {
  getDeckSharing,
  removeDeckCollaborator,
  setDeckCollaborator,
  updateDeckVisibility,
} from "@/features/deck-editor/deck-client";
import type { AccessibleDeckRole, DeckSharingState } from "@/features/decks/types";

type SharingDialogProps = {
  deckId: string;
  access: AccessibleDeckRole;
  visibility: "private" | "organization";
  onAccessChange: (access: AccessibleDeckRole) => void;
};

const ROLE_LABELS = {
  viewer: "Can view",
  editor: "Can edit",
  owner: "Owner",
} as const;

function accessLabel(access: AccessibleDeckRole): string {
  if (access === "viewer") {
    return "View only";
  }
  if (access === "editor") {
    return "Editor access";
  }
  return "Manage sharing";
}

export function SharingDialog({ deckId, access, visibility, onAccessChange }: SharingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<DeckSharingState | null>(null);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"viewer" | "editor" | "owner">("viewer");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canManage = access === "owner";

  if (!canManage) {
    return (
      <span className="editor-access-indicator" data-access={access}>
        <UserRound aria-hidden="true" />
        {accessLabel(access)}
      </span>
    );
  }

  const applyState = (next: DeckSharingState) => {
    setState(next);
    onAccessChange(next.access);
  };

  const refresh = async () => {
    const next = await getDeckSharing(deckId);
    applyState(next);
  };

  const open = () => {
    setError(null);
    dialogRef.current?.showModal();
    setLoading(true);
    void refresh()
      .catch((loadError) => {
        setError(
          loadError instanceof Error ? loadError.message : "Sharing settings could not load",
        );
      })
      .finally(() => setLoading(false));
  };

  const updateVisibility = async (
    nextVisibility: "private" | "organization",
    organizationId: string | null,
  ) => {
    setSaving("visibility");
    setError(null);
    try {
      applyState(
        await updateDeckVisibility({ deckId, visibility: nextVisibility, organizationId }),
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error ? updateError.message : "Visibility could not be updated",
      );
    } finally {
      setSaving(null);
    }
  };

  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving("invite");
    setError(null);
    try {
      await setDeckCollaborator({ deckId, email, role: inviteRole });
      setEmail("");
      await refresh();
    } catch (inviteError) {
      setError(
        inviteError instanceof Error ? inviteError.message : "This person could not be added",
      );
    } finally {
      setSaving(null);
    }
  };

  const updateRole = async (collaboratorEmail: string, role: "viewer" | "editor" | "owner") => {
    setSaving(collaboratorEmail);
    setError(null);
    try {
      await setDeckCollaborator({ deckId, email: collaboratorEmail, role });
      await refresh();
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : "Access could not be updated");
    } finally {
      setSaving(null);
    }
  };

  const remove = async (userId: string) => {
    setSaving(userId);
    setError(null);
    try {
      await removeDeckCollaborator({ deckId, userId });
      await refresh();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Access could not be removed");
    } finally {
      setSaving(null);
    }
  };

  const selectedOrganizationId = state?.organizationId ?? state?.organizations[0]?.id ?? null;

  return (
    <>
      <button className="editor-share-button" type="button" onClick={open}>
        <Share2 aria-hidden="true" />
        Share
      </button>
      <dialog className="sharing-dialog" ref={dialogRef} aria-labelledby="sharing-dialog-title">
        <div className="sharing-dialog-card">
          <header>
            <div>
              <span className="folio-label">Access &amp; collaboration</span>
              <h2 id="sharing-dialog-title">Share this presentation</h2>
              <p>
                Invite signed-in teammates or make the deck visible to one of your organizations.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close sharing dialog"
              onClick={() => dialogRef.current?.close()}
            >
              <X aria-hidden="true" />
            </button>
          </header>

          {loading ? (
            <div className="sharing-loading" role="status">
              Loading access settings…
            </div>
          ) : state ? (
            <>
              <fieldset className="sharing-visibility" disabled={saving !== null}>
                <legend>General access</legend>
                <label data-selected={state.visibility === "private" ? "true" : undefined}>
                  <input
                    type="radio"
                    name="sharing-visibility"
                    checked={state.visibility === "private"}
                    onChange={() => void updateVisibility("private", null)}
                  />
                  <LockKeyhole aria-hidden="true" />
                  <span>
                    <strong>Private</strong>
                    <small>Only explicitly invited collaborators can open this deck.</small>
                  </span>
                </label>
                <label data-selected={state.visibility === "organization" ? "true" : undefined}>
                  <input
                    type="radio"
                    name="sharing-visibility"
                    checked={state.visibility === "organization"}
                    disabled={state.organizations.length === 0}
                    onChange={() =>
                      selectedOrganizationId
                        ? void updateVisibility("organization", selectedOrganizationId)
                        : undefined
                    }
                  />
                  <Building2 aria-hidden="true" />
                  <span>
                    <strong>Organization</strong>
                    <small>All members can view; organization admins can manage.</small>
                  </span>
                </label>
                {state.visibility === "organization" && state.organizations.length > 0 ? (
                  <label className="sharing-organization-select">
                    <span>Organization</span>
                    <select
                      aria-label="Organization with access"
                      value={selectedOrganizationId ?? ""}
                      onChange={(event) =>
                        void updateVisibility("organization", event.target.value)
                      }
                    >
                      {state.organizations.map((organization) => (
                        <option key={organization.id} value={organization.id}>
                          {organization.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </fieldset>

              <section className="sharing-people" aria-labelledby="sharing-people-title">
                <div className="sharing-section-heading">
                  <div>
                    <span className="folio-label">People with access</span>
                    <h3 id="sharing-people-title">{state.collaborators.length} collaborators</h3>
                  </div>
                </div>
                <form className="sharing-invite-form" onSubmit={invite}>
                  <label>
                    <span className="sr-only">Collaborator email</span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="teammate@company.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </label>
                  <label>
                    <span className="sr-only">Collaborator role</span>
                    <select
                      aria-label="New collaborator role"
                      value={inviteRole}
                      onChange={(event) =>
                        setInviteRole(event.target.value as "viewer" | "editor" | "owner")
                      }
                    >
                      {Object.entries(ROLE_LABELS).map(([role, label]) => (
                        <option key={role} value={role}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" disabled={saving !== null || !email.trim()}>
                    Add
                  </button>
                </form>

                <ul className="sharing-collaborator-list">
                  {state.collaborators.map((collaborator) => (
                    <li key={collaborator.userId}>
                      <span className="sharing-avatar" aria-hidden="true">
                        {collaborator.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                      <span className="sharing-person-copy">
                        <strong>
                          {collaborator.name}
                          {collaborator.isPrimaryOwner ? <small>Primary owner</small> : null}
                        </strong>
                        <span>{collaborator.email}</span>
                      </span>
                      <select
                        aria-label={`Access for ${collaborator.name}`}
                        value={collaborator.role}
                        disabled={saving !== null || collaborator.isPrimaryOwner}
                        onChange={(event) =>
                          void updateRole(
                            collaborator.email,
                            event.target.value as "viewer" | "editor" | "owner",
                          )
                        }
                      >
                        {Object.entries(ROLE_LABELS).map(([role, label]) => (
                          <option key={role} value={role}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label={`Remove ${collaborator.name}`}
                        disabled={saving !== null || collaborator.isPrimaryOwner}
                        onClick={() => void remove(collaborator.userId)}
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : null}

          {error ? (
            <p className="sharing-error" role="alert">
              {error}
            </p>
          ) : null}
          <footer>
            <span>
              {state?.visibility === "organization" || visibility === "organization"
                ? "Organization access enabled"
                : "Private access"}
            </span>
            <button type="button" onClick={() => dialogRef.current?.close()}>
              Done
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
