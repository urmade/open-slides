import type { DeckPage } from "@/domain/deck-document";
import type { DeckCapabilities, EffectiveDeckRole } from "@/domain/deck-permissions";
import type { DesignSystemTokens } from "@/domain/design-system";
import type {
  Asset,
  DeckCollaboratorRole,
  DeckMetadata,
  DeckRevision,
  Organization,
  Theme,
} from "@/domain/entities";
import type { RenderAsset } from "@/features/deck-editor/rendering";

export type AccessibleDeckRole = Exclude<EffectiveDeckRole, null>;

export type DeckSummary = DeckMetadata & {
  access: AccessibleDeckRole;
};

export type DeckDetail = {
  deck: DeckMetadata;
  revision: DeckRevision;
  access: AccessibleDeckRole;
  theme: Theme | null;
  themes: Theme[];
  assets: Asset[];
};

export type WorkspaceOrganization = Pick<Organization, "id" | "name" | "slug">;

export type SharingCollaborator = {
  userId: string;
  name: string;
  email: string;
  role: DeckCollaboratorRole;
  isPrimaryOwner: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DeckSharingState = {
  deckId: string;
  visibility: DeckMetadata["visibility"];
  organizationId: string | null;
  access: AccessibleDeckRole;
  capabilities: DeckCapabilities;
  organizations: WorkspaceOrganization[];
  collaborators: SharingCollaborator[];
};

export type DeckPreview = {
  page: DeckPage;
  tokens: DesignSystemTokens | null;
  assets: RenderAsset[];
};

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
