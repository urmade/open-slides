import type {
  AnalyticsEventName,
  DeckCollaboratorRole,
  DeckVisibility,
  ExportFormat,
  ExportStatus,
  GenerationJob,
  OrganizationMembership,
} from "@/domain/entities";

export type ProfilesRow = {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  passport_issuer: string;
  passport_subject: string;
  created_at: string;
  updated_at: string;
};

export type OrganizationsRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
};

export type OrganizationMembershipsRow = {
  organization_id: string;
  user_id: string;
  role: OrganizationMembership["role"];
  created_at: string;
};

export type DecksRow = {
  id: string;
  owner_id: string;
  organization_id: string | null;
  title: string;
  description: string | null;
  visibility: DeckVisibility;
  theme_id: string | null;
  current_revision: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type DeckRevisionsRow = {
  id: string;
  deck_id: string;
  revision: number;
  document: unknown;
  created_by: string;
  created_at: string;
  message: string | null;
};

export type DeckCollaboratorsRow = {
  deck_id: string;
  user_id: string;
  role: DeckCollaboratorRole;
  created_at: string;
  updated_at: string;
};

export type ThemesRow = {
  id: string;
  organization_id: string | null;
  name: string;
  description: string | null;
  tokens: unknown;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type AssetsRow = {
  id: string;
  organization_id: string | null;
  owner_id: string | null;
  file_name: string;
  media_type: string;
  byte_size: number;
  storage_key: string;
  alt_text: string | null;
  attribution_notes: string | null;
  created_at: string;
};

export type GenerationJobsRow = {
  id: string;
  actor_id: string;
  organization_id: string | null;
  title: string;
  deck_id: string | null;
  result_revision: number | null;
  prompt: string;
  theme_id: string;
  cover_asset_id: string | null;
  page_count: number;
  visibility: DeckVisibility;
  idempotency_key: string;
  status: GenerationJob["status"];
  error: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
};

export type ExportRecordsRow = {
  id: string;
  deck_id: string;
  deck_revision: number;
  actor_id: string;
  format: ExportFormat;
  status: ExportStatus;
  error: string | null;
  created_at: string;
  completed_at: string | null;
};

export type AnalyticsEventsRow = {
  id: string;
  actor_id: string | null;
  organization_id: string | null;
  name: AnalyticsEventName;
  properties: unknown;
  occurred_at: string;
};

export type SupabaseDatabase = {
  public: {
    Tables: {
      profiles: { Row: ProfilesRow };
      organizations: { Row: OrganizationsRow };
      organization_memberships: { Row: OrganizationMembershipsRow };
      decks: { Row: DecksRow };
      deck_revisions: { Row: DeckRevisionsRow };
      deck_collaborators: { Row: DeckCollaboratorsRow };
      themes: { Row: ThemesRow };
      assets: { Row: AssetsRow };
      generation_jobs: { Row: GenerationJobsRow };
      export_records: { Row: ExportRecordsRow };
      analytics_events: { Row: AnalyticsEventsRow };
    };
  };
};

export type SupabaseTableName = keyof SupabaseDatabase["public"]["Tables"];
export type SupabaseRow<Table extends SupabaseTableName> =
  SupabaseDatabase["public"]["Tables"][Table]["Row"];
