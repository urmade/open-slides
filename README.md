# Grok Slides

Grok Slides is a Next.js workspace for turning complex ideas into structured, editable
presentations. It currently includes a versioned deck editor, deterministic local generation,
sharing and organization permissions, theme and asset catalogs, first-party analytics, and
browser-side PPTX/PDF/HTML export.

The application is still local-first. The JSON adapter is the only runnable persistence adapter;
the Supabase migration and TypeScript query mapping are activation groundwork, not a working
Supabase connection.

## Local setup

Requirements: Node.js 20.9+ and pnpm 10.

```bash
pnpm install
pnpm exec playwright install chromium
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The example configuration:

- uses Vercel Passport's development fixture;
- maps that fixture to the seeded `user-ada` profile; and
- stores an atomically written JSON database in `.data/database.json`.

The fixture and local data adapter are development conveniences, not production infrastructure.
Delete `.data/database.json` to recreate the deterministic seed on the next start.

## Architecture and security

The browser talks only to Next.js pages and route handlers. Next.js validates Vercel Passport
identity, applies application permissions, and accesses persistence through a single
`DataAdapter`. No Passport token, password, session, Supabase service key, or database credential
belongs in browser code or the profile table.

See [docs/architecture.md](docs/architecture.md) for:

- trust boundaries, permissions, and API behavior;
- the deck document/template and append-only revision model;
- local storage and Passport development/production behavior;
- analytics privacy and browser-export limitations;
- Vercel and Supabase activation prerequisites; and
- intentionally deferred LLM, queue, object-storage, and server-export work.

## Supabase status

`supabase/migrations/0001_core.sql` defines the current domain schema, indexes, append-only deck
revisions, and RLS defaults. Browser roles have no policies and their table grants are revoked;
future access is server-only through the Next.js BFF.

Do not set `DATA_ADAPTER=supabase` yet. Selection fails with an explicit error because no runtime
Supabase adapter or client dependency exists. Keep `DATA_ADAPTER=local` until the activation
checklist in [docs/architecture.md](docs/architecture.md) is complete.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

## Attribution

Parts of the browser export implementation adapt the MIT-licensed open-slide project by Yiwei Ho.
See [the bundled adaptation notice](src/features/deck-export/OPEN-SLIDE-NOTICE.md).
