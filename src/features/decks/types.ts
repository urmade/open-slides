import type { DeckPage } from "@/domain/deck-document";
import type { EffectiveDeckRole } from "@/domain/deck-permissions";
import type { DesignSystemTokens } from "@/domain/design-system";
import type { Asset, DeckMetadata, DeckRevision, Organization, Theme } from "@/domain/entities";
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
