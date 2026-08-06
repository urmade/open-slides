import type { EffectiveDeckRole } from "@/domain/deck-permissions";
import type { DeckMetadata, DeckRevision, Organization } from "@/domain/entities";

export type AccessibleDeckRole = Exclude<EffectiveDeckRole, null>;

export type DeckSummary = DeckMetadata & {
  access: AccessibleDeckRole;
};

export type DeckDetail = {
  deck: DeckMetadata;
  revision: DeckRevision;
  access: AccessibleDeckRole;
};

export type WorkspaceOrganization = Pick<Organization, "id" | "name" | "slug">;

export type ApiErrorPayload = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export type ApiDataPayload<T> = {
  data: T;
};
