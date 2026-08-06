begin;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function public.reject_deck_revision_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'deck revisions are append-only';
end;
$$;

create table public.profiles (
  id text primary key check (char_length(id) between 1 and 128),
  email text not null check (char_length(email) between 3 and 320),
  name text not null check (char_length(btrim(name)) between 1 and 300),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2000),
  passport_issuer text not null
    check (char_length(btrim(passport_issuer)) between 1 and 2000),
  passport_subject text not null
    check (char_length(btrim(passport_subject)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_passport_identity_key unique (passport_issuer, passport_subject),
  constraint profiles_updated_after_created check (updated_at >= created_at)
);

comment on table public.profiles is
  'Application user profiles synchronized from Vercel Passport. Contains no passwords, tokens, sessions, or other authentication secrets.';
comment on column public.profiles.passport_issuer is
  'Verified Vercel Passport issuer used only as a stable external identity key.';
comment on column public.profiles.passport_subject is
  'Verified Vercel Passport subject, unique together with passport_issuer.';

create index profiles_email_lower_idx on public.profiles (lower(email));

create table public.organizations (
  id text primary key check (char_length(id) between 1 and 128),
  name text not null check (char_length(btrim(name)) between 1 and 300),
  slug text not null
    check (
      char_length(slug) between 1 and 100
      and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_updated_after_created check (updated_at >= created_at)
);

create index organizations_slug_idx on public.organizations (slug);

create table public.organization_memberships (
  organization_id text not null references public.organizations (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index organization_memberships_user_idx
  on public.organization_memberships (user_id, organization_id);

create table public.themes (
  id text primary key check (char_length(id) between 1 and 128),
  organization_id text references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 300),
  description text
    check (description is null or char_length(btrim(description)) between 1 and 2000),
  tokens jsonb not null check (jsonb_typeof(tokens) = 'object'),
  is_default boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint themes_updated_after_created check (updated_at >= created_at)
);

create index themes_organization_name_idx
  on public.themes (organization_id, name);
create index themes_default_idx
  on public.themes (is_default)
  where is_default;

create table public.assets (
  id text primary key check (char_length(id) between 1 and 128),
  organization_id text references public.organizations (id) on delete cascade,
  owner_id text references public.profiles (id) on delete set null,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 500),
  media_type text not null check (char_length(btrim(media_type)) between 1 and 200),
  byte_size bigint not null check (byte_size >= 0),
  storage_key text not null check (char_length(btrim(storage_key)) between 1 and 1000),
  alt_text text check (alt_text is null or char_length(btrim(alt_text)) between 1 and 1000),
  attribution_notes text
    check (
      attribution_notes is null
      or char_length(btrim(attribution_notes)) between 1 and 2000
    ),
  created_at timestamptz not null default now()
);

create index assets_organization_created_idx
  on public.assets (organization_id, created_at, id);
create index assets_owner_created_idx
  on public.assets (owner_id, created_at, id);
create index assets_storage_key_idx on public.assets (storage_key);

create table public.decks (
  id text primary key check (char_length(id) between 1 and 128),
  owner_id text not null references public.profiles (id),
  organization_id text references public.organizations (id),
  title text not null check (char_length(btrim(title)) between 1 and 500),
  description text
    check (description is null or char_length(btrim(description)) between 1 and 2000),
  visibility text not null check (visibility in ('private', 'organization')),
  theme_id text references public.themes (id) on delete set null,
  current_revision integer not null check (current_revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint decks_organization_visibility_check
    check (visibility <> 'organization' or organization_id is not null),
  constraint decks_updated_after_created check (updated_at >= created_at),
  constraint decks_deleted_after_created
    check (deleted_at is null or deleted_at >= created_at)
);

create index decks_owner_updated_idx
  on public.decks (owner_id, updated_at desc, id)
  where deleted_at is null;
create index decks_organization_updated_idx
  on public.decks (organization_id, updated_at desc, id)
  where deleted_at is null;
create index decks_theme_idx on public.decks (theme_id);

create table public.deck_revisions (
  id text primary key check (char_length(id) between 1 and 128),
  deck_id text not null references public.decks (id) on delete cascade,
  revision integer not null check (revision > 0),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  created_by text not null references public.profiles (id),
  created_at timestamptz not null default now(),
  message text check (message is null or char_length(btrim(message)) between 1 and 500),
  constraint deck_revisions_deck_revision_key unique (deck_id, revision)
);

alter table public.decks
  add constraint decks_current_revision_fkey
  foreign key (id, current_revision)
  references public.deck_revisions (deck_id, revision)
  deferrable initially deferred;

create index deck_revisions_deck_created_idx
  on public.deck_revisions (deck_id, created_at, id);

create trigger deck_revisions_append_only
before update or delete on public.deck_revisions
for each row execute function public.reject_deck_revision_mutation();

create table public.deck_collaborators (
  deck_id text not null references public.decks (id) on delete cascade,
  user_id text not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('viewer', 'editor', 'owner')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (deck_id, user_id),
  constraint deck_collaborators_updated_after_created check (updated_at >= created_at)
);

create index deck_collaborators_user_idx
  on public.deck_collaborators (user_id, deck_id);
create index deck_collaborators_deck_role_idx
  on public.deck_collaborators (deck_id, role);

create table public.generation_jobs (
  id text primary key check (char_length(id) between 1 and 128),
  actor_id text not null references public.profiles (id),
  organization_id text references public.organizations (id),
  title text not null check (char_length(btrim(title)) between 1 and 500),
  deck_id text references public.decks (id),
  result_revision integer check (result_revision is null or result_revision > 0),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 100000),
  theme_id text not null references public.themes (id),
  cover_asset_id text references public.assets (id) on delete set null,
  page_count smallint not null check (page_count between 3 and 12),
  visibility text not null check (visibility in ('private', 'organization')),
  idempotency_key text not null
    check (char_length(btrim(idempotency_key)) between 8 and 200),
  status text not null check (status in ('queued', 'running', 'succeeded', 'failed')),
  error text check (error is null or char_length(btrim(error)) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  constraint generation_jobs_actor_idempotency_key
    unique (actor_id, idempotency_key),
  constraint generation_jobs_succeeded_result_check
    check (status <> 'succeeded' or (deck_id is not null and result_revision is not null)),
  constraint generation_jobs_updated_after_created check (updated_at >= created_at),
  constraint generation_jobs_started_after_created
    check (started_at is null or started_at >= created_at),
  constraint generation_jobs_completed_after_created
    check (completed_at is null or completed_at >= created_at),
  constraint generation_jobs_result_revision_fkey
    foreign key (deck_id, result_revision)
    references public.deck_revisions (deck_id, revision)
);

create index generation_jobs_actor_created_idx
  on public.generation_jobs (actor_id, created_at desc, id);
create index generation_jobs_organization_created_idx
  on public.generation_jobs (organization_id, created_at desc, id);
create index generation_jobs_status_updated_idx
  on public.generation_jobs (status, updated_at, id);

create table public.export_records (
  id text primary key check (char_length(id) between 1 and 128),
  deck_id text not null references public.decks (id) on delete cascade,
  deck_revision integer not null check (deck_revision > 0),
  actor_id text not null references public.profiles (id),
  format text not null check (format in ('pptx', 'pdf', 'html')),
  status text not null check (status in ('started', 'completed', 'failed')),
  error text check (error is null or char_length(btrim(error)) between 1 and 10000),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint export_records_deck_revision_fkey
    foreign key (deck_id, deck_revision)
    references public.deck_revisions (deck_id, revision),
  constraint export_records_completed_after_created
    check (completed_at is null or completed_at >= created_at)
);

create index export_records_deck_created_idx
  on public.export_records (deck_id, created_at, id);
create index export_records_actor_created_idx
  on public.export_records (actor_id, created_at, id);

create table public.analytics_events (
  id text primary key check (char_length(id) between 1 and 128),
  actor_id text references public.profiles (id) on delete set null,
  organization_id text references public.organizations (id) on delete set null,
  name text not null
    check (
      name in (
        'deck.created',
        'deck.opened',
        'deck.edited',
        'deck.deleted',
        'generation.started',
        'generation.completed',
        'generation.failed',
        'export.started',
        'export.completed',
        'export.failed',
        'theme.applied',
        'sharing.changed'
      )
    ),
  properties jsonb not null check (jsonb_typeof(properties) = 'object'),
  occurred_at timestamptz not null default now()
);

create index analytics_events_organization_occurred_idx
  on public.analytics_events (organization_id, occurred_at, id);
create index analytics_events_actor_occurred_idx
  on public.analytics_events (actor_id, occurred_at, id);
create index analytics_events_name_occurred_idx
  on public.analytics_events (name, occurred_at, id);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger organizations_set_updated_at
before update on public.organizations
for each row execute function public.set_updated_at();

create trigger themes_set_updated_at
before update on public.themes
for each row execute function public.set_updated_at();

create trigger decks_set_updated_at
before update on public.decks
for each row execute function public.set_updated_at();

create trigger deck_collaborators_set_updated_at
before update on public.deck_collaborators
for each row execute function public.set_updated_at();

create trigger generation_jobs_set_updated_at
before update on public.generation_jobs
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.decks enable row level security;
alter table public.deck_revisions enable row level security;
alter table public.deck_collaborators enable row level security;
alter table public.themes enable row level security;
alter table public.assets enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.export_records enable row level security;
alter table public.analytics_events enable row level security;

revoke all on table
  public.profiles,
  public.organizations,
  public.organization_memberships,
  public.decks,
  public.deck_revisions,
  public.deck_collaborators,
  public.themes,
  public.assets,
  public.generation_jobs,
  public.export_records,
  public.analytics_events
from anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.organizations,
  public.organization_memberships,
  public.decks,
  public.deck_revisions,
  public.deck_collaborators,
  public.themes,
  public.assets,
  public.generation_jobs,
  public.export_records,
  public.analytics_events
to service_role;

revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.reject_deck_revision_mutation()
  from public, anon, authenticated;

comment on schema public is
  'Grok Slides persistence. Browser roles have no table policies; the Next.js BFF is the only application data principal.';
comment on table public.deck_revisions is
  'Immutable snapshots of the versioned deck document. Updates and deletes are rejected.';
comment on table public.analytics_events is
  'First-party product events with allow-listed names and schemas; never store deck bodies, prompts, auth tokens, or arbitrary request payloads.';

commit;
