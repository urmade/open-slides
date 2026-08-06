# Grok Slides

A Next.js workspace for turning complex ideas into clear, editable presentations.

## Setup

Requirements: Node.js 20.9+ and pnpm 10.

```bash
pnpm install
pnpm exec playwright install chromium
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The example environment uses
Vercel Passport's development fixture and stores local adapter data in `.data/`; neither
setting is intended for production.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```
