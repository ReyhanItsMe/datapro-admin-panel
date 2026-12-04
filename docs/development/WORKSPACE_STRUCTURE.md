# Workspace Structure

**Updated for:** `v0.0.1`

DataPro Admin Panel uses **npm Workspaces** in a Modular Monolith layout aligned with `PRD.md`.

## Directory Map

| Path | Workspace Name | Purpose |
| --- | --- | --- |
| `apps/web` | `@datapro/web` | Frontend SPA (React 19, Vite, TanStack Router/Query/Table, Tailwind CSS v4) |
| `apps/server` | `@datapro/server` | Local Fastify 5 HTTP/WebSocket API server (`127.0.0.1:8080`) |
| `packages/contracts` | `@datapro/contracts` | Shared TypeScript interfaces for adapters, plugins, and core engines |
| `packages/shared` | `@datapro/shared` | Shared Zod schemas, constants, error codes, and utility helpers |
| `packages/core` | `@datapro/core` | Connection manager, adapter manager, query engine, metadata engine, plugin engine |
| `packages/security` | `@datapro/security` | Auth, CSRF protection, credential vault, encryption, rate limiting |
| `packages/ui` | `@datapro/ui` | Reusable UI primitives, components, icons, and themes |
| `packages/backup` | `@datapro/backup` | Backup, restore, and scheduling engines |
| `packages/import-export` | `@datapro/import-export` | SQL, CSV, JSON, and TSV parsers/importers/exporters |
| `packages/monitoring` | `@datapro/monitoring` | Activity, metrics, and performance tracking |
| `packages/adapters/*` | `@datapro/adapter-*` | Database adapters (`mysql`, `mariadb`, `postgresql`, `sqlite`, `mongodb`, `redis`) |
| `configs/*` | — | Shared `typescript`, `eslint`, and `vitest` base configurations |
| `docs/*` | — | Project documentation (`architecture`, `api`, `adapters`, `plugins`, `security`, `development`, `roadmap`) |
| `storage/*` | — | Runtime directories (`backups`, `cache`, `config`, `connections`, `exports`, `metadata`, `temporary`) |

## Clean Repository Rules

- Frontend code must reside strictly inside `apps/web/`, never in root `src/`.
- Temporary placeholder files (`ex.js`) are prohibited; empty directories retained for planned modules use `.gitkeep` only.
- Runtime files in `storage/` must never be committed to Git.
