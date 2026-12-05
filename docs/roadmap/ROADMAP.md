# DataPro Admin Panel Roadmap

## Selesai (`v0.1.0` – `v0.21.1`)
- Monorepo npm Workspaces (`apps/web`, `apps/server`, `packages/*`, `packages/adapters/*`)
- Autentikasi lokal, CSRF, rate limiter, & Blowfish credential vault
- Adapter penuh untuk PostgreSQL, MySQL, MariaDB, SQLite, MongoDB, dan Redis
- Database Explorer, Data Browser (TanStack Table + inline CRUD + drag columns), Query Workspace (CodeMirror, Visual Builder, `sql-formatter`, Timeout & Cancel Query)
- Structure & Schema DDL (Create Table, Columns, Indexes, Foreign Keys, Drop Table, SVG ERD) + Stored Procedures & Triggers + Create/Drop Database
- Import/Export (`.sql`, `.csv`, `.tsv`, `.json`, `.xml`, & `.xlsx` real + pratinjau baris & validasi kolom + server-side `/api/v1/export` & `/api/v1/import`)
- Backup/Restore & Jadwal Otomatis + Native CLI dump (`pg_dump`, `mysqldump`, `mongodump`)
- Live Monitoring via WebSocket (`/ws/monitoring`) dengan fallback SSE
- SSH Tunnel (`ssh2`) & Custom SSL Certificate (`ca`/`cert`/`key`)
- Dynamic Disk Plugin Loader & JSON Import
- Dokumentasi lengkap, Dockerfile/Compose, skrip produksi, & Playwright E2E + Vitest suite

## Rencana Lanjutan (`v1.0.0+`)
- Eksekusi plugin kode pihak ketiga berbasis Worker / isolated VM sandbox
- Konsolidasi driver native khusus MariaDB (sequences / system-versioned tables)
- Live integration test suite berbasis Testcontainers (MySQL/PostgreSQL/MongoDB/Redis)
- Distribusi desktop wrapper (Tauri / Electron) & paket binary lintas platform
