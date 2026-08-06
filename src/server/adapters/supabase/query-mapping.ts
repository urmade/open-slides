import {
  type AnalyticsEvent,
  AnalyticsEventSchema,
  type Asset,
  AssetSchema,
  type DeckCollaborator,
  DeckCollaboratorSchema,
  type DeckMetadata,
  DeckMetadataSchema,
  type DeckRevision,
  DeckRevisionSchema,
  type ExportRecord,
  ExportRecordSchema,
  type GenerationJob,
  GenerationJobSchema,
  type Organization,
  type OrganizationMembership,
  OrganizationMembershipSchema,
  OrganizationSchema,
  type Theme,
  ThemeSchema,
  type User,
  UserSchema,
} from "@/domain/entities";
import type { DataAdapter } from "@/server/adapters/data-adapter";

import type {
  AnalyticsEventsRow,
  AssetsRow,
  DeckCollaboratorsRow,
  DeckRevisionsRow,
  DecksRow,
  ExportRecordsRow,
  GenerationJobsRow,
  OrganizationMembershipsRow,
  OrganizationsRow,
  ProfilesRow,
  SupabaseRow,
  SupabaseTableName,
  ThemesRow,
} from "./database.types";

type DomainEntityByTable = {
  profiles: User;
  organizations: Organization;
  organization_memberships: OrganizationMembership;
  decks: DeckMetadata;
  deck_revisions: DeckRevision;
  deck_collaborators: DeckCollaborator;
  themes: Theme;
  assets: Asset;
  generation_jobs: GenerationJob;
  export_records: ExportRecord;
  analytics_events: AnalyticsEvent;
};

type FromRowMapping = {
  [Table in SupabaseTableName]: (row: SupabaseRow<Table>) => DomainEntityByTable[Table];
};

type ToRowMapping = {
  [Table in SupabaseTableName]: (entity: DomainEntityByTable[Table]) => SupabaseRow<Table>;
};

/**
 * Parse database values at the persistence boundary. JSONB columns remain
 * untrusted until the domain Zod schemas validate them.
 */
export const fromSupabaseRow = {
  profiles: (row: ProfilesRow) =>
    UserSchema.parse({
      id: row.id,
      email: row.email,
      name: row.name,
      avatarUrl: row.avatar_url,
      passportIssuer: row.passport_issuer,
      passportSubject: row.passport_subject,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
  organizations: (row: OrganizationsRow) =>
    OrganizationSchema.parse({
      id: row.id,
      name: row.name,
      slug: row.slug,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
  organization_memberships: (row: OrganizationMembershipsRow) =>
    OrganizationMembershipSchema.parse({
      organizationId: row.organization_id,
      userId: row.user_id,
      role: row.role,
      createdAt: row.created_at,
    }),
  decks: (row: DecksRow) =>
    DeckMetadataSchema.parse({
      id: row.id,
      ownerId: row.owner_id,
      organizationId: row.organization_id,
      title: row.title,
      description: row.description,
      visibility: row.visibility,
      themeId: row.theme_id,
      currentRevision: row.current_revision,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    }),
  deck_revisions: (row: DeckRevisionsRow) =>
    DeckRevisionSchema.parse({
      id: row.id,
      deckId: row.deck_id,
      revision: row.revision,
      document: row.document,
      createdBy: row.created_by,
      createdAt: row.created_at,
      message: row.message,
    }),
  deck_collaborators: (row: DeckCollaboratorsRow) =>
    DeckCollaboratorSchema.parse({
      deckId: row.deck_id,
      userId: row.user_id,
      role: row.role,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
  themes: (row: ThemesRow) =>
    ThemeSchema.parse({
      id: row.id,
      organizationId: row.organization_id,
      name: row.name,
      description: row.description,
      tokens: row.tokens,
      isDefault: row.is_default,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
  assets: (row: AssetsRow) =>
    AssetSchema.parse({
      id: row.id,
      organizationId: row.organization_id,
      ownerId: row.owner_id,
      fileName: row.file_name,
      mediaType: row.media_type,
      byteSize: row.byte_size,
      storageKey: row.storage_key,
      altText: row.alt_text,
      attributionNotes: row.attribution_notes,
      createdAt: row.created_at,
    }),
  generation_jobs: (row: GenerationJobsRow) =>
    GenerationJobSchema.parse({
      id: row.id,
      actorId: row.actor_id,
      organizationId: row.organization_id,
      title: row.title,
      deckId: row.deck_id,
      resultRevision: row.result_revision,
      prompt: row.prompt,
      themeId: row.theme_id,
      coverAssetId: row.cover_asset_id,
      pageCount: row.page_count,
      visibility: row.visibility,
      idempotencyKey: row.idempotency_key,
      status: row.status,
      error: row.error,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      startedAt: row.started_at,
      completedAt: row.completed_at,
    }),
  export_records: (row: ExportRecordsRow) =>
    ExportRecordSchema.parse({
      id: row.id,
      deckId: row.deck_id,
      deckRevision: row.deck_revision,
      actorId: row.actor_id,
      format: row.format,
      status: row.status,
      error: row.error,
      createdAt: row.created_at,
      completedAt: row.completed_at,
    }),
  analytics_events: (row: AnalyticsEventsRow) =>
    AnalyticsEventSchema.parse({
      id: row.id,
      actorId: row.actor_id,
      organizationId: row.organization_id,
      name: row.name,
      properties: row.properties,
      occurredAt: row.occurred_at,
    }),
} satisfies FromRowMapping;

export const toSupabaseRow = {
  profiles: (entity: User): ProfilesRow => ({
    id: entity.id,
    email: entity.email,
    name: entity.name,
    avatar_url: entity.avatarUrl,
    passport_issuer: entity.passportIssuer,
    passport_subject: entity.passportSubject,
    created_at: entity.createdAt,
    updated_at: entity.updatedAt,
  }),
  organizations: (entity: Organization): OrganizationsRow => ({
    id: entity.id,
    name: entity.name,
    slug: entity.slug,
    created_at: entity.createdAt,
    updated_at: entity.updatedAt,
  }),
  organization_memberships: (entity: OrganizationMembership): OrganizationMembershipsRow => ({
    organization_id: entity.organizationId,
    user_id: entity.userId,
    role: entity.role,
    created_at: entity.createdAt,
  }),
  decks: (entity: DeckMetadata): DecksRow => ({
    id: entity.id,
    owner_id: entity.ownerId,
    organization_id: entity.organizationId,
    title: entity.title,
    description: entity.description,
    visibility: entity.visibility,
    theme_id: entity.themeId,
    current_revision: entity.currentRevision,
    created_at: entity.createdAt,
    updated_at: entity.updatedAt,
    deleted_at: entity.deletedAt,
  }),
  deck_revisions: (entity: DeckRevision): DeckRevisionsRow => ({
    id: entity.id,
    deck_id: entity.deckId,
    revision: entity.revision,
    document: entity.document,
    created_by: entity.createdBy,
    created_at: entity.createdAt,
    message: entity.message,
  }),
  deck_collaborators: (entity: DeckCollaborator): DeckCollaboratorsRow => ({
    deck_id: entity.deckId,
    user_id: entity.userId,
    role: entity.role,
    created_at: entity.createdAt,
    updated_at: entity.updatedAt,
  }),
  themes: (entity: Theme): ThemesRow => ({
    id: entity.id,
    organization_id: entity.organizationId,
    name: entity.name,
    description: entity.description,
    tokens: entity.tokens,
    is_default: entity.isDefault,
    created_at: entity.createdAt,
    updated_at: entity.updatedAt,
  }),
  assets: (entity: Asset): AssetsRow => ({
    id: entity.id,
    organization_id: entity.organizationId,
    owner_id: entity.ownerId,
    file_name: entity.fileName,
    media_type: entity.mediaType,
    byte_size: entity.byteSize,
    storage_key: entity.storageKey,
    alt_text: entity.altText,
    attribution_notes: entity.attributionNotes,
    created_at: entity.createdAt,
  }),
  generation_jobs: (entity: GenerationJob): GenerationJobsRow => ({
    id: entity.id,
    actor_id: entity.actorId,
    organization_id: entity.organizationId,
    title: entity.title,
    deck_id: entity.deckId,
    result_revision: entity.resultRevision,
    prompt: entity.prompt,
    theme_id: entity.themeId,
    cover_asset_id: entity.coverAssetId,
    page_count: entity.pageCount,
    visibility: entity.visibility,
    idempotency_key: entity.idempotencyKey,
    status: entity.status,
    error: entity.error,
    created_at: entity.createdAt,
    updated_at: entity.updatedAt,
    started_at: entity.startedAt,
    completed_at: entity.completedAt,
  }),
  export_records: (entity: ExportRecord): ExportRecordsRow => ({
    id: entity.id,
    deck_id: entity.deckId,
    deck_revision: entity.deckRevision,
    actor_id: entity.actorId,
    format: entity.format,
    status: entity.status,
    error: entity.error,
    created_at: entity.createdAt,
    completed_at: entity.completedAt,
  }),
  analytics_events: (entity: AnalyticsEvent): AnalyticsEventsRow => ({
    id: entity.id,
    actor_id: entity.actorId,
    organization_id: entity.organizationId,
    name: entity.name,
    properties: entity.properties,
    occurred_at: entity.occurredAt,
  }),
} satisfies ToRowMapping;

export type SupabaseQueryPlan = {
  mode: "read" | "write" | "transaction";
  tables: readonly SupabaseTableName[];
};

function queryPlan(
  mode: SupabaseQueryPlan["mode"],
  ...tables: SupabaseTableName[]
): SupabaseQueryPlan {
  return { mode, tables };
}

/**
 * Design-time mapping from every persistence-port method to its SQL sources.
 * Transaction entries require an atomic SQL function or transaction in the
 * future runtime adapter; they must not be decomposed into independent calls.
 */
export const SUPABASE_QUERY_MAP = {
  getUserById: queryPlan("read", "profiles"),
  getUserByEmail: queryPlan("read", "profiles"),
  getUserByPassportIdentity: queryPlan("read", "profiles"),
  listUsersByOrganization: queryPlan("read", "organization_memberships", "profiles"),
  createUser: queryPlan("write", "profiles"),
  syncUserFromPassport: queryPlan("write", "profiles"),
  getOrganizationById: queryPlan("read", "organizations"),
  listOrganizationsForUser: queryPlan("read", "organization_memberships", "organizations"),
  getOrganizationMembership: queryPlan("read", "organization_memberships"),
  listOrganizationMemberships: queryPlan("read", "organization_memberships"),
  createDeck: queryPlan("transaction", "decks", "deck_revisions"),
  listDecks: queryPlan("read", "decks"),
  getDeckById: queryPlan("read", "decks"),
  getDeckRevision: queryPlan("read", "decks", "deck_revisions"),
  listDeckRevisions: queryPlan("read", "deck_revisions"),
  appendDeckRevision: queryPlan("transaction", "decks", "deck_revisions"),
  updateDeckSharing: queryPlan("write", "decks"),
  softDeleteDeck: queryPlan("write", "decks"),
  getDeckCollaborator: queryPlan("read", "deck_collaborators"),
  listDeckCollaborators: queryPlan("read", "deck_collaborators"),
  countDeckCollaboratorsByRole: queryPlan("read", "deck_collaborators"),
  upsertDeckCollaborator: queryPlan("write", "deck_collaborators"),
  deleteDeckCollaborator: queryPlan("write", "deck_collaborators"),
  getThemeById: queryPlan("read", "themes"),
  listThemes: queryPlan("read", "themes"),
  createAsset: queryPlan("write", "assets"),
  getAssetById: queryPlan("read", "assets"),
  listAssets: queryPlan("read", "assets"),
  deleteAsset: queryPlan("write", "assets"),
  createGenerationJob: queryPlan("write", "generation_jobs"),
  getGenerationJobById: queryPlan("read", "generation_jobs"),
  getGenerationJobByIdempotencyKey: queryPlan("read", "generation_jobs"),
  updateGenerationJob: queryPlan("write", "generation_jobs"),
  createExportRecord: queryPlan("write", "export_records"),
  getExportRecordById: queryPlan("read", "export_records"),
  listExportRecordsForDeck: queryPlan("read", "export_records"),
  updateExportRecord: queryPlan("write", "export_records"),
  appendAnalyticsEvent: queryPlan("write", "analytics_events"),
  listAnalyticsEvents: queryPlan("read", "analytics_events"),
} satisfies Record<keyof DataAdapter, SupabaseQueryPlan>;
