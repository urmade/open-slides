# Grok Slides architecture

## System shape

Grok Slides is a Next.js application with a browser UI and a server-only backend-for-frontend
(BFF). The major dependency direction is:

```text
Browser UI
  -> Next.js pages and /api route handlers
    -> authentication and application services
      -> repository ports / DataAdapter
        -> local JSON adapter (runnable today)
        -> Supabase adapter (schema and mapping groundwork only)
```

Domain schemas in `src/domain/` are the source of truth for application values. Route schemas
validate untrusted request bodies, services enforce business rules, repository ports describe
persistence operations, and adapters translate those operations to a storage model. The server
container creates one complete `DataAdapter`; services do not mix backends.

Generation currently uses a deterministic local implementation. Export currently runs in the
browser. Neither feature calls a hosted model, queue, or server-side renderer.

## Trust boundaries

### Browser to BFF

The browser is untrusted. It may submit stale revisions, guessed IDs, invalid JSON, or forged
organization IDs. Every data route reads Vercel Passport identity on the server, parses input, and
checks permissions before acting. A hidden UI control is not authorization.

The browser must never receive:

- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_DB_URL`;
- Passport tokens or connector secrets;
- database credentials; or
- internal service credentials added by future model, queue, storage, or export providers.

Only `NEXT_PUBLIC_` variables are eligible for browser bundling. None of the future Supabase
variables use that prefix.

### Passport to application profile

Vercel Passport is the identity provider. The application stores a profile keyed by the unique
pair `(passport_issuer, passport_subject)`. Profiles contain display identity only: ID, email,
name, avatar URL, stable Passport issuer/subject, and timestamps. They contain no password hash,
access/refresh token, cookie, session, connector secret, or other authentication secret.

Passport establishes who the caller is. Application services decide what that profile may do.

### BFF to persistence

The local adapter runs only in the Next.js server process. The future Supabase adapter must also
run only in that process and use server-only credentials.

The core Supabase migration enables RLS on every application table, creates no browser policies,
and revokes all table privileges from `anon` and `authenticated`. This is deliberate: Passport
users are not Supabase Auth users, and the browser must not query Supabase directly. Supabase's
`service_role` is granted table access for the future BFF adapter and bypasses RLS; it must be
treated as a production secret.

Until database-level application principals exist, service-layer permission checks are the
authorization control. RLS is currently a deny-by-default browser boundary, not a duplicate of
the application's user/organization model.

## Deck documents and revisions

A deck has mutable metadata and an append-only sequence of immutable document snapshots:

- `decks.current_revision` points at the active revision;
- `deck_revisions` is unique on `(deck_id, revision)`;
- a database trigger rejects revision updates and deletes; and
- the current-revision foreign key is deferred so creating a deck and its first revision, or
  appending a revision and advancing the pointer, can happen in one transaction.

Writes use optimistic concurrency. A client sends `expectedRevision`; if the stored current
revision differs, the API returns `409 revision_conflict` instead of overwriting newer work.
Future Supabase implementations must preserve the two transaction boundaries identified in
`SUPABASE_QUERY_MAP`: create deck + initial revision, and append revision + update deck metadata.

The current document schema is `schemaVersion: 1`. It supports up to 200 pages and these templates:

| Template | Intended content |
| --- | --- |
| `cover` | Eyebrow, title, subtitle, presenter, optional background asset |
| `section` | Section label, title, and subtitle |
| `bullets` | Title and structured bullet/detail items |
| `two-column` | Two independently structured content columns |
| `cards` | A grid of labeled cards with optional assets |
| `quote` | Quote, attribution, and role |
| `image-focus` | Asset-led page with alt text, caption, fit, and focal point |
| `closing` | Closing title, call to action, and contact |

Every page has a stable page ID and speaker notes. Documents are validated on write and again when
untrusted JSONB rows are mapped back into the domain. Schema upgrades belong in
`deck-document-migrations.ts`; old revisions stay immutable.

## Local data

With `DATA_ADAPTER=local`, data lives in `.data/database.json` by default. A different directory
can be selected with `GROK_SLIDES_DATA_DIR`.

The local adapter:

- initializes deterministic users, organization, deck, themes, and asset metadata;
- migrates older JSON database versions on read;
- validates the whole database with Zod before writing;
- serializes writes within one Node.js process; and
- writes a mode-`0600` temporary file, syncs it, and atomically renames it into place.

This is useful for development and tests, but it is not a multi-process database, durable object
store, backup system, or horizontally scalable deployment target. Concurrent Next.js instances
would not share the in-memory write queue. Vercel's runtime filesystem is not durable application
storage, so production deployment cannot rely on this adapter.

## Passport behavior

### Local development

`.env.example` enables Passport's development fixture and configures
`GROK_SLIDES_PASSPORT_DEV_USER_ID=user-ada`. An unverified identity is accepted only when Passport
marks it as local and the application is not in production. It is then synchronized onto that
seeded profile. The configured development profile must already exist.

Fixture identity variables are for local development only. Do not copy their enabled values into a
production Vercel environment.

### Preview and production

When `NODE_ENV=production` or `VERCEL_ENV=production`, the Passport adapter disables development
mode and rejects unverified identity. A first-time verified identity must include an email. The
application creates a profile for its issuer/subject pair; subsequent requests synchronize
display fields without storing Passport credentials.

Before deploying, configure Vercel Passport for the project and deployment domains, set
`NEXT_PUBLIC_APP_URL` to the canonical HTTPS URL, remove/disable `VERCEL_PASSPORT_DEV`, and verify
that preview domains have an intentional Passport configuration.

## Permissions

Deck capabilities are `view`, `present`, `export`, `edit`, and `manage`.

| Effective role | Capabilities |
| --- | --- |
| Viewer | view, present, export |
| Editor | viewer capabilities plus edit |
| Owner | editor capabilities plus manage |

The deck's `ownerId` always has owner capability. An explicit deck collaborator may be viewer,
editor, or owner. For an organization-visible deck, organization members gain viewer capability;
organization admins and owners gain owner capability. If several rules apply, the strongest role
wins. Private decks do not grant access from organization membership alone.

Only managers may change visibility or collaborators. The application prevents removing or
downgrading the final owner. Organization-scoped themes/assets require membership, while global
library items are available to signed-in users. A person must sign in once, creating a profile,
before they can be found for sharing.

## HTTP API

All routes except health require a valid Passport identity. Successful data responses use
`{ "data": ... }`; errors use `{ "error": { "code", "message", "details"? } }`.

| Method and route | Purpose |
| --- | --- |
| `GET /api/health` | Process health response |
| `GET, POST /api/decks` | List accessible decks or create a blank deck |
| `GET, PATCH, DELETE /api/decks/:deckId` | Read a revision, append an updated revision, or soft-delete |
| `POST /api/decks/:deckId/duplicate` | Duplicate an accessible deck |
| `GET, PATCH /api/decks/:deckId/sharing` | Read or change sharing visibility |
| `PUT /api/decks/:deckId/sharing/collaborators` | Add/change a collaborator by email |
| `DELETE /api/decks/:deckId/sharing/collaborators/:userId` | Remove a collaborator |
| `GET /api/themes` | List usable global and organization themes |
| `GET /api/assets` | List usable global, owned, and organization assets |
| `POST /api/generation/jobs` | Run an idempotent generation request |
| `GET /api/generation/jobs/:jobId` | Read the caller's generation job |
| `POST /api/decks/:deckId/exports` | Record browser export start/completion/failure |

Generation accepts an idempotency key. Reuse with the same normalized request returns the existing
job; reuse for different input returns `409 idempotency_conflict`. Generation currently executes
inside the request despite the job-shaped API.

## Analytics privacy

Analytics is first-party application data stored through the selected data adapter. Event names
are allow-listed:

`deck.created`, `deck.opened`, `deck.edited`, `deck.deleted`, `generation.started`,
`generation.completed`, `generation.failed`, `export.started`, `export.completed`,
`export.failed`, `theme.applied`, and `sharing.changed`.

Properties are separately validated per event and contain operational IDs, revision/slide counts,
format, source, or sharing-change metadata. They do not contain deck documents, slide text,
generation prompts, Passport tokens, request headers, or arbitrary client payloads. Actor and
organization IDs are used for active-user and organization aggregate calculations.

Before production, define retention/deletion policy, support account and organization erasure, and
review whether persistent actor IDs should be pseudonymized. Do not broaden `properties` to an
unvalidated telemetry bag.

## Browser export

Exports are generated on the user's device. The server records status metadata but does not receive
the generated file.

- PPTX walks the rendered DOM and emits editable native text, shapes, and images where possible.
  Unsupported/atomic content (including SVG, canvas, video, iframe, and object elements) may be
  rasterized. Fonts and layout can differ if a font is unavailable in PowerPoint/Google Slides.
- PDF prepares print-only 1920×1080 pages and opens the browser print dialog. The user must choose
  PDF and appropriate margins/background settings. Browser print behavior, especially Safari's,
  varies; CSS gradients are neutralized for reliability.
- HTML downloads a browser-viewable package. External/cross-origin assets still depend on CORS,
  availability, and browser security rules.

Pop-up/download policy, large decks, device memory, remote image CORS, font loading, and browser
implementation differences can all affect results. A telemetry “completed” event means the
browser exporter finished its flow; it cannot prove that the user retained or later opened the
file. Server-side deterministic export is deferred.

The print and DOM-scene extraction paths adapt portions of
[open-slide](https://github.com/yiwei/open-slide), copyright 2026 Yiwei Ho, under the MIT License.
The required notice is bundled in
[`src/features/deck-export/OPEN-SLIDE-NOTICE.md`](../src/features/deck-export/OPEN-SLIDE-NOTICE.md).

## Vercel deployment prerequisites

A production-capable Vercel deployment requires all of the following:

1. A Vercel project using a supported Node.js runtime and the repository's pnpm lockfile.
2. Vercel Passport configured for production domains, with development fixtures disabled.
3. `NEXT_PUBLIC_APP_URL` set to the canonical HTTPS origin.
4. Durable persistence. The local adapter is not valid on Vercel; the Supabase runtime adapter
   must be implemented and verified before selecting it.
5. Server-only Supabase variables configured only after that adapter exists. Never expose the
   service role key as `NEXT_PUBLIC_*`.
6. An asset-storage decision. Seeded static assets work, but user-uploaded object storage is not
   implemented.
7. Operational policy for migrations, backups, analytics retention, incident response, and secret
   rotation.
8. Successful lint, typecheck, unit tests, production build, and browser export smoke tests in the
   deployment browser matrix.

## Supabase activation and migration

`supabase/migrations/0001_core.sql` mirrors the current domain:

- profiles and unique Passport issuer/subject identities;
- organizations and memberships;
- decks, append-only revisions, and collaborators;
- themes and asset metadata;
- generation jobs and idempotency;
- export records and analytics events; and
- foreign keys, checks, indexes, updated-at triggers, and deny-by-default browser access.

The migration assumes a Supabase Postgres environment with the standard `anon`, `authenticated`,
and `service_role` roles. `SUPABASE_DB_URL` is an operator/migration credential; `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` are future BFF runtime settings. All are intentionally blank in
`.env.example`.

Activation must not be reduced to changing `DATA_ADAPTER`:

1. Create a separate Supabase project/environment and review the migration.
2. Apply it using the team's controlled Supabase CLI or migration pipeline, for example
   `supabase db push --db-url "$SUPABASE_DB_URL"`.
3. Implement a server-only adapter that satisfies the complete `DataAdapter` interface. Use
   `database.types.ts`, `fromSupabaseRow`, `toSupabaseRow`, and `SUPABASE_QUERY_MAP`; do not bypass
   Zod parsing of JSONB.
4. Implement transactional SQL/RPC operations for deck creation and revision appends. Preserve
   expected-revision conflict behavior and translate database errors into repository errors.
5. Seed/migrate profiles, organizations, memberships, themes, assets, decks, and revisions. Do not
   copy local Passport fixture identities into production.
6. Add integration tests against an isolated database, including RLS/browser-denial tests,
   identity uniqueness, append-only revision enforcement, idempotency races, and transaction
   rollback.
7. Configure secrets in Vercel, rotate any values used during testing, deploy a preview, and run
   data/permission/export smoke tests.
8. Only then set `DATA_ADAPTER=supabase`.

Today, choosing Supabase fails deliberately with missing-implementation/config guidance. There is
no `@supabase/supabase-js` dependency and no claimed runtime connectivity.

### Future database-level principal strategy

The long-term design should add defense in depth without making the browser a Supabase client.
A recommended direction is:

1. Keep Passport verification and all API traffic in the BFF.
2. For each transaction, derive the internal profile ID and allowed organization IDs.
3. Set transaction-local, non-user-controlled Postgres settings such as `app.user_id` and
   `app.organization_ids`, or call narrowly scoped `security definer` functions that receive the
   internal principal.
4. Add RLS policies that read those settings through locked-down helper functions and mirror the
   tested capability model.
5. Reset principal state automatically at transaction end, audit privileged functions, pin
   `search_path`, and test connection-pool reuse for identity leakage.

An alternative is a short-lived, BFF-minted database JWT with internal profile/organization
claims. It must not be the raw Passport token, and claim freshness/revocation must be designed
before use. Until one strategy is implemented and tested, the service role remains BFF-only and
application authorization remains mandatory.

## Deferred work

The following are intentionally out of scope for the current implementation:

- hosted LLM/provider selection, prompt safety, model evaluation, and cost controls;
- a durable queue/worker, leases, retries, cancellation, and dead-letter handling;
- user upload APIs, object storage, signed URLs, malware/media processing, and lifecycle cleanup;
- the runtime Supabase adapter, database integration tests, and data migration;
- database-level application-principal RLS policies;
- server-side PPTX/PDF/HTML rendering and durable export artifacts; and
- production analytics retention/erasure automation and external observability integration.

The current deterministic generator, synchronous jobs, static asset metadata, local JSON database,
and browser exporter should not be described as substitutes for those systems.
