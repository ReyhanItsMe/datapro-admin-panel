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

## Membersihkan sisa tahap lama

Repo ini sempat menyimpan berkas dari beberapa tahap awal (scaffolding Vite di root, folder kosong
ber-`.gitkeep`, komponen yang sudah digantikan). Untuk menyamakan dengan struktur terbaru:

```bash
npm run cleanup:dry   # lihat apa yang akan dihapus
npm run cleanup       # hapus
npm run build && npm run typecheck && npm run lint && npm test
```

Aturan yang dipakai sejak `v0.33.0`:

- **Tidak ada folder kosong** dan **tidak ada folder yang hanya berisi `.gitkeep`**, kecuali folder data
  runtime (`storage/*`, `plugins/official/music-player/tracks`).
- Folder dibuat bersamaan dengan kode + test-nya, bukan disiapkan lebih dulu.
- Berkas yang namanya tidak muncul di kode mana pun dianggap mati (kecuali titik masuk: `main.tsx`,
  `index.ts`, `*.test.ts`, isi `docs/` dan `scripts/`).
- Scaffolding lama di root (`index.html`, `vite.config.ts`, `tsconfig.app.json`, `tsconfig.node.json`,
  `public/`) tidak dipakai — yang aktif hanya versi di dalam `apps/web/`.

## Titik masuk (sejak v1.0.0)

| Perintah | Berkas | Kegunaan |
| --- | --- | --- |
| `npm start` | `scripts/start.mjs` | instalasi → wizard → build → server (satu port) |
| `npm run setup` | `scripts/setup.mjs` | wizard penyiapan pertama |
| `npm run dev` | Vite + tsx | pengembangan dua port (HMR) |
| `npm run cleanup` | `scripts/cleanup-legacy.sh` | bersihkan berkas sisa tahap lama |

`scripts/*.mjs` sengaja tanpa dependensi (`node:*` saja) agar bisa dijalankan sebelum `npm install` selesai dan
di lingkungan minimal seperti Termux.

Server menyajikan UI hasil build lewat `apps/server/src/bootstrap/staticWeb.ts`; pada mode pengembangan berkas itu
tidak aktif karena `apps/web/dist` belum tentu ada, sehingga Vite dev server yang melayani UI.
