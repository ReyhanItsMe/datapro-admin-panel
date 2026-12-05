# DataPro Admin Panel

Universal, local-first, cross-platform database administration platform.

**Current Version:** `0.7.0`  
**Architecture:** Modular Monolith (npm Workspaces)

## Workspace Layout

- `apps/web` (`@datapro/web`) — React 19 + TypeScript + Vite + TanStack Router & Query frontend
- `apps/server` (`@datapro/server`) — Fastify 5 local API server (`127.0.0.1:8080`)
- `packages/core` (`@datapro/core`) — Core orchestration engines
- `packages/contracts` (`@datapro/contracts`) — Adapter, plugin, and engine contracts
- `packages/shared` (`@datapro/shared`) — Shared constants, schemas, types, and utilities
- `packages/security` (`@datapro/security`) — Authentication, CSRF, encryption, and credential vault
- `packages/ui` (`@datapro/ui`) — Shared UI primitives and themes
- `packages/adapters/*` — Database adapters (`mysql`, `mariadb`, `postgresql`, `sqlite`, `mongodb`, `redis`)
- `packages/backup`, `packages/import-export`, `packages/monitoring` — Supporting domain modules
- `configs/` — Shared TypeScript, ESLint, and Vitest configurations
- `docs/` — Architecture, API, adapter, plugin, security, roadmap, and development docs
- `storage/` — Local runtime storage (ignored by Git)

## Quick Start

```bash
npm install
npm run dev
```

### Useful Scripts

- `npm run dev` — Start the web frontend (`@datapro/web`)
- `npm run dev:server` — Start the Fastify API server (`@datapro/server`)
- `npm run build` — Build `@datapro/web` and `@datapro/server`
- `npm run typecheck` — Run TypeScript typechecking across workspaces
- `npm run lint` — Run ESLint across the repository
- `npm run test` — Run Vitest test suite

## Documentation & Versioning Policy

Every update — whether Major (`x.*.*`), Minor (`*.x.*`), or Patch (`*.*.x`) — **must** update `CHANGELOG.md` and the corresponding documentation under `docs/`. See [`docs/development/VERSIONING.md`](./docs/development/VERSIONING.md).
