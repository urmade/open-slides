# open-slide — Agent Guide

The deck workspace is this directory (`my-deck/`). Run `npm run dev` and all `slides/`, `themes/`, and `node_modules/` paths below are relative to here.

You are authoring **slides** in this repo. Every slide is arbitrary React code that you write.

## Hard rules

- Put your slide under `slides/<kebab-case-id>/`.
- The entry is `slides/<id>/index.tsx`.
- Put slide-specific images/videos/fonts under `slides/<id>/assets/`. For assets reused across decks or themes (logos, avatars), use the global `assets/` folder and import via `@assets/...`.
- Do **not** touch `package.json`, `open-slide.config.ts`, or other slides.
- Do not add dependencies. Use only `react` and standard web APIs.

## Which skill to use

Skills live in `.cursor/skills/`. Read the relevant `SKILL.md` when a workflow applies:

- **Drafting a new deck** — `create-slide`. Scoping questions, structure, and hand-off.
- **Applying inspector comments** (`@slide-comment` markers in a page) — `apply-comments`.
- **Creating or extracting a theme** — `create-theme`. Themes live as markdown under `themes/<id>.md` and are read by `create-slide` before authoring.
- **Resolving "this page" / "this element"** — when the user references the current slide or selection without naming it, read `current-slide`. It reads the dev server's `node_modules/.open-slide/current.json` for slide, page, and inspector-picked element.
- **Any slide edit (required)** — read `slide-authoring` **and** `pptx-design` before writing. Authoring covers canvas/type/layout; PPTX design keeps boxes editable (fill contrast, one text frame per card, nowrap chips). Do not wait for an export request.
- **Dev server / PPTX download** — `ensure-dev-server`. PPTX export runs in the browser; keep Vite running.

Keep this file short: hard rules only. Deeper guidance lives in the skills above.

## Updating skills

Built-in skills ship with `@open-slide/core`. Cursor-specific copies live in `.cursor/skills/`.

To pull upstream skill updates from the package:

```bash
npm update @open-slide/core
npm run sync:skills
```

Then re-copy or re-apply Cursor adaptations to `.cursor/skills/` — `sync:skills` writes to `.agents/skills/` and `.claude/skills/` (Claude Code format), not `.cursor/skills/`.

`npm run dev` detects drift on startup and offers to sync. Preview changes with `npm exec open-slide sync:skills --dry-run`.

## Cursor Cloud specific instructions

This repo is a two-project workspace, each with its own package manager (the startup update script installs both):

- `my-deck/` — this deck workspace. Uses **npm** (`npm install`, then `npm run dev`). Consumes the *published* `@open-slide/core`.
- `open-slide-framework/` — the open-slide framework/runtime (pnpm + Turbo monorepo). Uses **pnpm** (`pnpm install`). Its own dev/build/test/lint commands are documented in `open-slide-framework/AGENTS.md`.

Running the deck (two servers, see the `spin-up-dev-servers` rule for details):

- **5173** — `cd my-deck && npm run dev` (deck against the published core).
- **5174** — `cd my-deck && node ../open-slide-framework/packages/core/bin.js dev --port 5174 --no-skills-check` (same deck against the *local* framework core, for the unreleased editable-PPTX export). This does not require building the framework first — its `packages/core` is run directly.

Notes for future agents:

- Use the ambient `node`/`npm`/`pnpm` on `PATH`. The `spin-up-dev-servers` rule references `$HOME/.local/node-v22.16.0/bin`, which does not exist here; ignore that path.
- `open-slide dev` prints a "Skills out of date … run sync:skills" warning on startup. It is harmless — the server still serves on the port.
- Framework health checks: `pnpm -C open-slide-framework test` (vitest, all pass) and `pnpm -C open-slide-framework build` (all packages, including the `web` Next.js site) both succeed. **`pnpm typecheck` and `pnpm check` (biome) currently fail on pre-existing errors in `packages/core/src/app/lib/export-pptx-native.ts`** (non-null assertions + a type/unused-var error) — these are committed issues unrelated to environment setup, so do not assume you broke the toolchain.
