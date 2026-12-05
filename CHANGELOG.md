# Changelog

All notable changes to **DataPro Admin Panel** are documented in this file.

The format follows [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH` (`x.*.*`, `*.x.*`, `*.*.x`).  
Per project policy, **every update** (`x.*.*`, `*.x.*`, or `*.*.x`) must update this changelog and the relevant files in `docs/`.

## [0.21.1] - 2026-12-06

### Fixed
- **MP3 Streaming 404 pada Nama File Berkoma/Petik & Drag Floating Player (`pluginMusicService.ts`, `FloatingMusicPlayer.tsx`)**:
  - Memperbaiki bug sanitasi nama file yang mengubah tanda koma (`,`), petik tunggal (`'`), dan karakter legal lain menjadi `_` sehingga permintaan `GET /api/v1/plugins/music-player/tracks/:filename` mengembalikan `404`.
  - Menggunakan `@dnd-kit/core` (`DndContext` + `useDraggable`) untuk menggeser popup window maupun ikon launcher mengambang secara mulus di desktop & mobile, serta memigrasikan playback ke `howler` (`html5: true`) dan pembacaan metadata/cover art ID3 ke `music-metadata`.

### Changed
- **Arsitektur Folder Plugin (`1 Folder = 1 Plugin`) (`pluginService.ts`, `plugins/official/`, `PluginsPage.tsx`, `docs/plugins/PLUGINS.md`)**:
  - Menata ulang struktur plugin disk agar setiap plugin memiliki foldernya sendiri (`plugins/official/<plugin-id>/plugin.json`, contoh: `plugins/official/erd-pro-exporter/plugin.json` dan `plugins/official/music-player/plugin.json` beserta `README.md` & `tracks/`).
  - Pemindai `pluginService.ts` sekarang membaca subfolder plugin (`plugin.json` / `manifest.json`) serta mengekspos field `pluginDir` di API & kartu **Plugins** (dengan fallback kompatibilitas untuk manifest `.json` tunggal).

### Added
- **Official Plugin: Floating MP3 Music Player (`plugins/official/music-player/`, `pluginMusicService.ts`, `FloatingMusicPlayer.tsx`, `musicPlayerStore.ts`)**:
  - Menambahkan plugin resmi pemutar MP3 lokal dengan ikon mengambang di seluruh halaman, window popup *draggable* yang dapat ditutup tanpa menjeda lagu, kontrol Play/Pause, Next/Prev, Shuffle, Repeat, Volume, Seek bar, Playlist & Upload `.mp3`, streaming HTTP `206 Partial Content` (`Range`), serta pemulihan otomatis posisi detik & status pemutaran setelah halaman di-refresh.
- **Server-Side Excel `.xlsx` Import, Preview & Export (`routes/importExport.ts`, `ImportExportPage.tsx`)**:
  - Memindahkan pemrosesan `.xlsx` multi-sheet dan pratinjau `.xlsx`/`.xls` (`POST /api/v1/import/preview`) sepenuhnya ke server Fastify sehingga seluruh format (`.sql`, `.xlsx`, `.csv`, `.tsv`, `.json`, `.xml`) diproses di backend.

## [0.21.0] - 2026-12-06

### Fixed
- **Responsive Mobile Toolbar Layout (`StructurePage.tsx`, `QueryEditorPage.tsx`, `ExplorerPage.tsx`, `DataBrowserPage.tsx`, `UsersPage.tsx`, `ConnectionsPage.tsx`)**:
  - Memperbaiki bentrok/tumpang-tindih antara dropdown `CustomSelect` dan tombol aksi di layar mobile dengan mengganti `flex-wrap` + `flex-1 min-w-0` yang menyempit menjadi tata letak vertikal terstruktur (`flex-col lg:flex-row`) di viewport sempit.

### Added
- **Query Execution Timeout & Cancellation (`queryCancellationService.ts`, `connections.ts`, `QueryEditorPage.tsx`)**:
  - Menambahkan parameter `timeoutMs` & `queryId` pada `POST /api/v1/connections/:id/query` serta endpoint `POST /api/v1/connections/:id/query/cancel` (`KILL QUERY` / `pg_cancel_backend` / abort lokal).
  - Menambahkan pemilih Timeout (`10d`, `30d`, `60d`, `Tanpa Batas`) dan tombol **Batal** saat eksekusi kueri berlangsung.
- **Server-Side Import/Export (`importExport.ts`, `ImportExportPage.tsx`)**:
  - Menambahkan endpoint `POST /api/v1/export` (SQL/CSV/TSV/JSON/XML) dan `POST /api/v1/import` (hingga 10.000 baris) pada server Fastify.
- **WebSocket Live Monitoring (`monitoringWs.ts`, `MonitoringPage.tsx`, `vite.config.ts`)**:
  - Menambahkan kanal WebSocket terautentikasi `GET /ws/monitoring` menggunakan `@fastify/websocket`, dengan fallback otomatis ke SSE `EventSource`.
- **Playwright E2E, Integration Tests, Dokumentasi & Packaging (`playwright.config.ts`, `tests/`, `docs/`, `scripts/start-prod.sh`, `Dockerfile`, `docker-compose.yml`)**:
  - Melengkapi seluruh dokumentasi di `docs/` (`api`, `adapters`, `security`, `plugins`, `roadmap`), skrip produksi, konfigurasi Docker, serta tes E2E & integrasi.

## [0.20.0] - 2026-12-04

### Added
- **Excel `.xlsx` Export & Tabular Import Preview + Column Validation (`ImportExportPage.tsx`)**:
  - Ekspor real `.xlsx` multi-sheet via paket `xlsx` (menggantikan XML `.xls` lama) serta dukungan impor `.xlsx`, `.xls`, `.csv`, `.tsv`, `.json`, dan `.sql`.
  - Menambahkan pratinjau 5 baris pertama, validasi kecocokan kolom terhadap tabel tujuan secara live, dan eksekusi batch terukur (100 baris/batch).
- **Dialek `sql-formatter` & Dynamic Plugin Loader (`QueryEditorPage.tsx`, `pluginService.ts`, `PluginsPage.tsx`)**:
  - Menggunakan `sql-formatter` dengan dialek engine aktif (`mysql`, `mariadb`, `postgresql`, `sqlite`) untuk merapikan kueri SQL.
  - Menambahkan pemindaian manifest plugin disk di `plugins/official/*.json` (`plugins/official/erd-pro-exporter.json`) dan `plugins/community/*.json`, serta tombol **Impor JSON** di `PluginsPage.tsx`.
- **SSH Tunnel (`ssh2`) & Custom SSL Certificate (`ConnectionsPage.tsx`, `sshTunnelService.ts`, `connectionService.ts`, adapters)**:
  - Menambahkan `sshTunnelService.ts` untuk meneruskan port lokal TCP melalui bastion SSH (`password` atau `privateKey` PEM terenkripsi).
  - Menambahkan dukungan `ca`, `cert`, `key`, dan `rejectUnauthorized` di seluruh adapter jaringan (`mysql`, `mariadb`, `postgresql`, `mongodb`, `redis`) beserta UI konfigurasi lanjutan di `ConnectionsPage.tsx`.

## [0.19.0] - 2026-12-04

### Added
- **Create Table & Foreign Key Management UI (`StructurePage.tsx`)**:
  - Menambahkan modal **Buat Tabel Baru** (`CREATE TABLE`) dengan editor kolom dinamis (`Primary Key`, `Auto Increment` sesuai dialek SQLite/MySQL/PostgreSQL, dan tipe data).
  - Menambahkan manajemen **Add / Drop Foreign Key** (`ALTER TABLE ADD/DROP CONSTRAINT`) di tab **Relasi / FK** untuk MySQL/MariaDB dan PostgreSQL.
- **Stored Procedures, Functions & Triggers Inspector (`ExplorerPage.tsx` & `schemaExtrasService.ts`)**:
  - Menambahkan endpoint `GET /api/v1/connections/:id/routines` dan tab **Procedures & Triggers** di `ExplorerPage.tsx` untuk memeriksa definisi `PROCEDURE`, `FUNCTION`, dan `TRIGGER` (MySQL/MariaDB, PostgreSQL, SQLite triggers).
- **Create & Drop Database UI (`ExplorerPage.tsx` & `schemaExtrasService.ts`)**:
  - Menambahkan endpoint `POST /api/v1/connections/:id/databases` dan `DELETE /api/v1/connections/:id/databases/:dbName` (dengan proteksi database sistem) beserta modal **Buat DB** dan konfirmasi **Hapus DB** di `ExplorerPage.tsx`.

## [0.18.0] - 2026-12-04

### Added
- **3 Fitur Lanjutan Batch 2 (Lengkap)**:
  1. **User & Privileges Engine-Native (`UsersPage.tsx` & `dbUserService.ts`)**: Menambahkan endpoint `PATCH /api/v1/db-users/privileges` dan modal **Hak Akses** untuk memperbarui `GRANT/REVOKE` (MySQL/MariaDB), `ALTER ROLE/GRANT` (PostgreSQL), `updateUser` (MongoDB), dan `ACL SETUSER` (Redis).
  2. **Bulk Export XML/Excel + CSV/JSON Import + Engine-Native Backup (`ImportExportPage.tsx`, `BackupPage.tsx`, `backupService.ts`)**: Menambahkan format ekspor **XML (`.xml`)** & **Excel Multi-Sheet Workbook (`.xls`)**, tombol Pilih Semua/Kosongkan tabel, impor langsung **`.csv`/`.tsv`/`.json`** ke tabel tujuan, serta endpoint `GET /api/v1/backup/capabilities` & mode dump native (`mysqldump`/`pg_dump`/`mongodump`).
  3. **Diagram ERD & Visual Query Builder (`StructurePage.tsx` & `QueryEditorPage.tsx`)**: Menambahkan tab **Diagram ERD** (kartu tabel + garis relasi FK SVG otomatis) di `StructurePage` dan panel **Visual Query Builder** (tabel, filter WHERE, ORDER BY, LIMIT, pemilihan kolom) di `QueryEditorPage`.

## [0.17.0] - 2026-12-04

### Added
- **phpMyAdmin-Inspired Server Collation, Charset & Server Info Panel**:
  - Added `CollationService` (`apps/server/src/services/collationService.ts`) and endpoints `GET /api/v1/connections/:id/collations` & `PUT /api/v1/connections/:id/collation` supporting MySQL/MariaDB (`SHOW CHARACTER SET`, `information_schema.COLLATIONS`, `SET NAMES ... COLLATE`), PostgreSQL (`pg_collation`, `pg_encoding_to_char`), SQLite (`PRAGMA encoding` + `BINARY`/`NOCASE`/`RTRIM`), and MongoDB/Redis UTF-8 info.
  - Added **Server Saat Ini & Penyortiran Koneksi** card and **Set Karakter dan Kolase** modal (grouped by charset with `bawaan` badge & live search filter) on `DashboardPage.tsx`.
- **Real-Time Device, Node/V8 Runtime, Storage, RAM & CPU Telemetry**:
  - Extended `MonitoringService` (`/api/v1/monitoring` & `/api/v1/monitoring/stream` SSE) with `device` (hostname, OS, arch, CPU model/cores, load average), `runtime` (Node.js, V8, PID, heap used/total, RSS, uptime), and `storage` (disk total/used/free via `fs.statfsSync` + DataPro `storage/`, `backups/`, `sqlite/` byte usage).
  - Displayed live telemetry cards on both `DashboardPage.tsx` (via SSE) and `MonitoringPage.tsx`.
- **3 Fitur Lanjutan**:
  1. **DDL Lanjutan (`StructurePage.tsx`)**: Added `RENAME COLUMN`, `DROP COLUMN`, `CREATE [UNIQUE] INDEX`, `DROP INDEX`, and `DROP TABLE` across SQL dialects with confirmation dialogs.
  2. **Sinkronisasi Query History ke Server (`QueryHistoryService`)**: Persists query executions automatically in `storage/query-history.json` (`GET/DELETE /api/v1/query-history`) and syncs into `QueryEditorPage.tsx` and `DashboardPage.tsx`.
  3. **Scheduled Backups (`BackupPage.tsx` & `backupService.ts`)**: Added `/api/v1/backup/schedules` (`hourly`, `every6h`, `daily`, `weekly`), background scheduler timer in `app.ts`, toggle active, Run Now, and Delete schedule.

## [0.16.1] - 2026-12-04

### Added & Improved
- **Real-Time Monitoring Stream (`GET /api/v1/monitoring/stream` via SSE)**:
  - Added Server-Sent Events (SSE) endpoint streaming live CPU %, RSS memory, active DB sessions, and operational logs on a configurable interval (`1s`–`5s`, default `1.5s`).
  - Updated `MonitoringPage.tsx` with `EventSource` live streaming, `LIVE SSE` / `Dijeda` status pill, Pause/Resume toggle, interval selector, real-time inline SVG sparkline charts for CPU & Memory RSS (last 30 samples), and working log clearing (`DELETE /api/v1/monitoring/logs`).
- **Persistent Desktop Sidebar & Navigation State (`localStorage`)**:
  - Updated `useSidebarStore` (`datapro.sidebar.v2`) to persist `desktopLeftOpen` and `desktopRightOpen` in `localStorage` and automatically restore both drawers in desktop mode across browser refreshes (`syncViewportDefaults` & `onRehydrateStorage`), without leaving mobile overlays stuck open on small viewports.
  - Added `apps/web/src/stores/sidebarStore.test.ts`.

## [0.16.0] - 2026-12-04

### Added
- **Backup & Restore API & UI (`/api/v1/backup`)**:
  - Added `BackupService` (`apps/server/src/services/backupService.ts`) & `routes/backup.ts` supporting snapshot creation (`Full Database` or `Selected Tables`), SHA-256 checksum verification, restore execution, `.json` download, and deletion under `storage/backups/` & `storage/backups.json`.
  - Wired `BackupPage.tsx` with target connection/database/scope/table selection, storage summary, download, restore confirmation, and delete confirmation.
- **Monitoring API & UI (`/api/v1/monitoring`)**:
  - Added `MonitoringService` (`apps/server/src/services/monitoringService.ts`) & `routes/monitoring.ts` exposing OS/Node CPU & RAM usage, uptime, per-engine active session inspection (`pg_stat_activity`, `SHOW PROCESSLIST`, Redis `CLIENT LIST`, MongoDB/SQLite active handles), and an operational event/error log ring buffer.
  - Wired `MonitoringPage.tsx` with live metrics cards, Active Sessions table, and Event & Error Logs tab.
- **Database Engine User Management API & UI (`/api/v1/db-users`)**:
  - Added `DbUserService` (`apps/server/src/services/dbUserService.ts`) & `routes/dbUsers.ts` supporting `LIST`, `CREATE`, and `DROP` operations for PostgreSQL roles, MySQL/MariaDB users, MongoDB users, and Redis ACL users (while keeping panel login strictly single-user local admin, and returning an informative `supported: false` message for file-based SQLite).
  - Wired `UsersPage.tsx` with engine user table, Create User modal, and Delete User confirmation.
- **Plugin Registry API & UI (`/api/v1/plugins`)**:
  - Added `PluginService` (`apps/server/src/services/pluginService.ts`) & `routes/plugins.ts` persisting built-in & custom plugin manifests to `storage/plugins.json`.
  - Wired `PluginsPage.tsx` with enable/disable toggles and custom plugin registration/deletion.
- **Environment & Package Prerequisites Documentation**:
  - Added [`docs/development/ENVIRONMENT.md`](./docs/development/ENVIRONMENT.md) covering `pkg` (Termux Android), `apt` (Ubuntu/Debian), `dnf`, `pacman`, `brew`, `winget`, and Docker Compose.
  - Added backend integration tests in `apps/server/src/routes/modules.test.ts` and synced `AboutPage.tsx` & `/api/v1/system/info` to `v0.16.0`.

## [0.15.0] - 2026-12-04

### Added
- **PostgreSQL, MongoDB, and Redis Database Adapters (Full Engine Coverage)**:
  - **PostgreSQL (`@datapro/adapter-postgresql`)**: Built `packages/adapters/postgresql` using `pg` (`Pool` per `(connectionId, database)`), supporting local & cloud PostgreSQL (Supabase, Neon, RDS, port `5432`, TLS/SSL), `pg_database` listing, multi-schema `information_schema.tables`, columns/constraints/indexes/foreign keys/size inspection, and query execution with `BigInt`/`BYTEA`/`Date`/JSON normalization.
  - **MongoDB (`@datapro/adapter-mongodb`)**: Built `packages/adapters/mongodb` using `mongodb` (`MongoClient`), supporting local (`mongodb://127.0.0.1:27017`) and Atlas SRV (`mongodb+srv://...`, TLS) connections, `listDatabases`, collection discovery, inferred document schema + `collStats` + indexes, JSON MQL execution (`find`, `aggregate`, `insertOne`, `insertMany`, `updateOne`/`updateMany`, `deleteOne`/`deleteMany`, `count`, `createCollection`/`dropCollection`, raw `command`), and `SELECT * FROM <collection>` browsing fallback.
  - **Redis (`@datapro/adapter-redis`)**: Built `packages/adapters/redis` using `ioredis`, supporting local Redis (`127.0.0.1:6379`), ACL username/password, logical DB `db0`–`db15`, TLS/SSL (Upstash/Redis Cloud), `SCAN`-based keyspace discovery, `DBSIZE` + `INFO memory` metadata, Redis CLI execution (`PING`, `GET`, `SET`, `KEYS`, `SCAN`, `HGETALL`, `LRANGE`, `DEL`, `INFO`, etc.), and `SELECT * FROM "all_keys"` browsing fallback.
  - **Full Frontend Integration**: Added `mongodb` and `redis` to `connectionSchema`, `connectionStore`, `ConnectionsPage`, `DatabaseSidebar` (`MG` / `RD` badges, MQL/Redis quick queries, PostgreSQL `SERIAL PRIMARY KEY` support), `ExplorerPage`, `DataBrowserPage` (live MongoDB document CRUD & Redis `SET`/`DEL`), and `QueryEditorPage`.
  - Added unit tests for all three new adapters (`postgresqlAdapter.test.ts`, `mongodbAdapter.test.ts`, `redisAdapter.test.ts`) and schema tests.

## [0.14.0] - 2026-12-04

### Added
- **MySQL / MariaDB / TiDB Adapter (`@datapro/adapter-mysql`)**:
  - Built `packages/adapters/mysql` powered by pure-JS `mysql2/promise` (Termux & cross-platform friendly) supporting MySQL, MariaDB, and TiDB / TiDB Cloud (port `4000` with TLS/SSL `minVersion: 'TLSv1.2'` when `ssl: true`).
  - Implemented connection pooling, `SHOW DATABASES` (filtering internal schemas by default if user databases exist), `SHOW FULL TABLES`, full `information_schema` + `SHOW INDEX` metadata inspection (columns, keys, indexes, foreign keys, data/index size label), and multi-statement SQL execution with `USE <db>`, `affectedRows`, and `BigInt`/`Buffer`/`Date` normalization.
  - Wired `MysqlAdapter` into `ConnectionService` (`mysql` & `mariadb` engines, default port `3306`) and updated `/api/v1/connections/:id/tables` & `/tables/:table` routes to accept optional `?database=` query parameter.
  - Added unit tests in `packages/adapters/mysql/src/mysqlAdapter.test.ts`.
- **Multi-Database Navigation & MySQL Dialect Support on Frontend**:
  - Added `quoteSqlId` helper (`\`...\`` backticks for `mysql`/`mariadb`, `"..."` for `sqlite`/`postgresql`) across `DatabaseSidebar`, `DataBrowserPage`, `ExplorerPage`, `StructurePage`, `QueryEditorPage`, and `ImportExportPage`.
  - Updated `sidebarStore` (`tablesByDatabase`, `selectedDatabaseName`), `DatabaseSidebar` (lazy per-database table fetching + `AUTO_INCREMENT` & `VARCHAR(255)` in Create Table modal), and all SQL pages with a **Database selector** whenever a connection exposes multiple databases.
  - Added TiDB Cloud (port `4000` + TLS/SSL) helper description on the SSL toggle in `ConnectionsPage`.

## [0.13.1] - 2026-12-04

### Added & Fixed
- **Sidebar Three-Dot (`⋮`) Quick Action Menus & Create Table Modal**:
  - Added three-dot (`MoreVertical`) action menus directly on **Connection**, **Database (`main`)**, and **Table/View** nodes in `DatabaseSidebar.tsx`.
  - Database actions: *Buka Database (Explorer)*, *Tambah Tabel Baru* (built-in `CREATE TABLE` modal with columns, `PRIMARY KEY`, `AUTOINCREMENT`, `NOT NULL`), *Query Database*, *Import / Export Database*, and *Segarkan Daftar Tabel*.
  - Table/View actions: *Buka Data Tabel* (auto-navigates to Data Browser), *Buka di Split Panel 2*, *Kelola Struktur*, *Inspeksi Metadata*, *Query SELECT \* Baru*, *Arsipkan / Ekspor*, *Salin Nama Tabel*, and *Hapus Tabel / View* (`DROP TABLE/VIEW` with confirmation).
  - Connection actions: *Tambah Tabel Baru*, *Segarkan Daftar Tabel*, *Buka Query Workspace*, *Hubungkan / Putuskan Koneksi*, and *Kelola di Connections*.
- **UI Overflow & Narrow-Viewport Layout Fixes**:
  - Added `min-w-0` and `overflow-x-hidden` to the center workspace & `<main>` container in `AppShell.tsx`.
  - Converted rigid single-line toolbars to `flex-wrap` with responsive `min-w-[160px]` controls across `DataBrowserPage`, `ExplorerPage`, `StructurePage`, `QueryEditorPage`, `ConnectionsPage`, `ImportExportPage`, and `TopHeader` so controls wrap cleanly instead of clipping when both sidebars are open.

## [0.13.0] - 2026-12-04

### Changed & Removed
- **Zero Dummy Data & Live SQLite Workspace Integration**:
  - Removed all mock/dummy datasets (`mockDatabaseTree.ts`, `mockMetadata.ts`, `mockNoSqlData.ts`, `MongoDocumentViewer.tsx`, `RedisKeyBrowser.tsx`) and hardcoded sample data in `DashboardPage`, `DatabaseSidebar`, `CommandPalette`, `ExplorerPage`, `StructurePage`, `DataBrowserPage`, `QueryEditorPage`, `ImportExportPage`, `BackupPage`, `MonitoringPage`, `UsersPage`, and `PluginsPage`.
  - Wired `DatabaseSidebar`, `CommandPalette`, `DashboardPage`, `ExplorerPage`, `StructurePage` (`ALTER TABLE ADD COLUMN`), `DataBrowserPage` (live `SELECT`/`INSERT`/`UPDATE`/`DELETE`), `QueryEditorPage` (live SQL execution + real history), and `ImportExportPage` (live SQL/CSV/JSON/TSV export & `.sql` import) directly to the real backend `/api/v1/connections*` endpoints.
  - Modules without backend endpoints yet (`Backup`, `Monitoring`, `Users`, `Plugins`, `MongoDB`, `Redis`) now display honest empty states and backend connection status.

## [0.12.0] - 2026-12-04

### Added
- **Database Contracts, Credential Vault & SQLite Adapter**:
  - Implemented `@datapro/contracts` (`packages/contracts/src/index.ts`) defining the unified `DatabaseAdapter` interface and metadata/query DTOs.
  - Added AES-256-GCM credential vault (`packages/security/src/credential-vault/credentialVault.ts`) deriving encryption key from `blowfishSecret`.
  - Implemented `@datapro/adapter-sqlite` (`packages/adapters/sqlite/src/sqliteAdapter.ts`) powered by `sql.js` with file persistence on write queries, `PRAGMA` metadata inspection, and `createSqliteDatabaseFile` helper.
  - Added `ConnectionService` (`storage/connections.json`) and Fastify routes `/api/v1/connections*` + `/api/v1/fs/browse` & `/api/v1/fs/sqlite-create`.
  - Added `SqliteFileBrowserModal.tsx` and wired `useConnectionStore` + `ConnectionsPage.tsx` directly to the backend API (supporting browsing local `.sqlite`/`.db` files, creating new/sample SQLite files, testing, connecting, and disconnecting).
  - Added unit/integration tests in `packages/adapters/sqlite/src/sqliteAdapter.test.ts` and `apps/server/src/routes/connections.test.ts`, plus `docs/architecture/ADAPTERS_AND_CONNECTIONS.md`.

## [0.11.0] - 2026-12-04

### Added
- **Runtime Settings (`Setelan`) & Display Name Personalization**:
  - Added backend `/api/v1/settings` (`GET` & `PUT`, protected by `createAuthPreHandler` + CSRF) backed by `storage/settings.json` (`apps/server/src/services/settingsService.ts`).
  - Added `useSettingsStore` (`apps/web/src/stores/settingsStore.ts`) and upgraded `SettingsPage.tsx` with customizable **Nama Panggilan (`displayName`)** (replaces `"Local Admin (root)"` / `"root"` in Dashboard greeting and sidebar profile), **Nama Workspace (`workspaceTitle`)**, **Mode Padat (Compact)**, **Metrik Eksekusi Query**, **Baris Default Data Browser**, **Query Timeout**, **Maksimum Hasil Query**, **Konfirmasi Operasi Destruktif**, and read-only server config status cards.
  - Added optional `"storage": { "dir": "./storage" }` section to `datapro.config.example.json` / `runtimeConfigSchema` and auto-bootstrap of missing `datapro.config.json` on first run (never overwriting an existing config).
  - Excluded `datapro.config.json` and `storage/*.json` from `.gitignore` and release `.zip` packages so user secrets/configs are never overwritten on updates.

### Fixed
- **Input Focus Styling in Dark Mode**:
  - Removed `focus:bg-white` across all `<input>`, `<textarea>`, and `<CustomSelect>` controls (`SettingsPage`, `ConnectionsPage`, `DataBrowserPage`, `ExplorerPage`, `StructurePage`, `UsersPage`, `LoginPage`, `DatabaseSidebar`, `MongoDocumentViewer`, `RedisKeyBrowser`, `CustomSelect`) so focus highlights ONLY the border (`focus:border-neutral-950 dark:focus:border-white`) without turning fields into unreadable solid white blocks.

## [0.10.1] - 2026-12-04

### Changed
- **Unified `npm run dev` & Login Retry UX**:
  - Updated root `npm run dev` script to start both `@datapro/web` (Vite `5173`) and `@datapro/server` (Fastify `8080`) concurrently so Vite's `/api` proxy never hits `ECONNREFUSED 127.0.0.1:8080` when running `npm run dev`.
  - Kept `npm run dev:web` and `npm run dev:server` available for standalone execution.
  - Added a **"Coba lagi"** reconnect button on `LoginPage.tsx` when backend startup is still completing.
  - Updated `README.md` and `docs/architecture/AUTH_BACKEND.md`.

## [0.10.0] - 2026-12-04

### Added
- **Backend Single-Admin Local Auth (`@datapro/security` + `apps/server`)**:
  - Added root `datapro.config.json` & `datapro.config.example.json` supporting 64-character `blowfishSecret`, `username` (default `root`), `password`, `encryptedPassword` (`scrypt` vs plain-text comparison), `allowNoPassword` (without-password toggle), and `sessionTtlSeconds`.
  - Implemented `@datapro/security` modules: `passwordHash.ts` (`scrypt` + `timingSafeEqual` + 64-char `generateBlowfishSecret`), `sessionToken.ts` (HMAC-SHA256 stateless session cookies), `csrfToken.ts`, and `loginRateLimiter.ts`.
  - Implemented Fastify auth routes (`GET /api/v1/auth/me`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`), `createAuthPreHandler` (`apps/server/src/hooks/authGuard.ts`), protected `GET /api/v1/system/info`, and runtime config loader (`apps/server/src/config/authConfig.ts`).
  - Added CLI scripts `npm run generate:password` (`generate-password` alias) and `npm run generate:secret`, plus `npm run dev:all` to launch web + server concurrently.
  - Wired frontend `LoginPage.tsx`, `authStore.ts`, `loginSchema.ts`, `router/index.tsx`, `FeatureSidebar.tsx`, and `CommandPalette.tsx` to real `/api/v1/auth/*` endpoints and policy detection.
  - Added unit/integration tests in `packages/security/src/security.test.ts` and `apps/server/src/routes/auth.test.ts`, plus `docs/architecture/AUTH_BACKEND.md`.

## [0.9.1] - 2026-12-04

### Changed
- **Split Screen Desktop Gating, Minimum Pane Size & Boundary Toast Alerts**:
  - Disabled Split Screen rendering, header switcher (`TopHeader.tsx`), `CommandPalette.tsx` split actions, `DatabaseSidebar.tsx` split context item, and `AppShell.tsx` workspace context menu split options on mobile viewports (`< 1024px`), activating automatically when using desktop mode (`useIsDesktop()`).
  - Enforced pixel-aware minimum dimensions on Split Screen panes in `AppShell.tsx` (`340px` min width for horizontal split, `220px` min height for vertical split, dynamically bounded via `ResizeObserver` so narrow desktop containers never overflow or break UI).
  - Added custom in-app toast notifications (`useToastStore`) triggered once per boundary hit when panel resizing reaches its minimum or maximum limit across Split Screen divider (`AppShell.tsx`), Query Editor split pane (`ResizableSplitPane.tsx`), and desktop sidebars (`DatabaseSidebar.tsx`, `FeatureSidebar.tsx`).
  - Updated `docs/architecture/WORKSPACE_UX.md`.

## [0.9.0] - 2026-12-04

### Added
- **Frontend Readiness & API Integration Layer (Part B Complete)**:
  - Added typed REST contracts in `apps/web/src/types/api.ts` matching PRD Section 14 (`/api/v1/*`).
  - Added centralized HTTP client (`apps/web/src/services/apiClient.ts`) with `credentials: 'include'`, `X-CSRF-Token` mutation header, `AbortController` timeout, `ApiClientError` normalization, and `401 Unauthorized` handler registered in `App.tsx`.
  - Added `dataproService.ts` and `queryKeys.ts` for TanStack Query integration.
  - Added safe `localStorage` persistence (`persistStorage.ts`) across `authStore.ts`, `themeStore.ts`, `sidebarStore.ts`, `splitViewStore.ts`, `connectionStore.ts`, and `queryWorkspaceStore.ts`.
  - Added `lazyRouteComponent` code-splitting and `requireAuthSession` (`beforeLoad`) route guard in `router/index.tsx` + `<Suspense>` fallback in `RootLayout.tsx`.
  - Added Vitest unit tests (`loginSchema.test.ts`, `connectionSchema.test.ts`, `apiClient.test.ts`, `splitViewStore.test.ts`, `authStore.test.ts`).
  - Added `docs/architecture/FRONTEND_SERVICES.md` and updated `docs/architecture/ROUTING.md`.

### Removed
- Removed `.gitkeep` placeholders from `apps/web/src/{types,services}/` and `apps/web/src/features/query-workspace/`.

## [0.8.1] - 2026-12-04

### Changed
- **MT Manager-Style Split Screen Selection & Action Picker**:
  - Removed the `<CustomSelect>` dropdown from Split Panel 2 and replaced it with active-pane selection (`activePane: 1 | 2` in `useSplitViewStore`) plus `SplitPagePickerModal.tsx` (visual action grid modal).
  - Added MT Manager-style visual focus feedback on the active split panel: outer drop shadow in light mode, outer white/silver glow in dark mode, and recessed opacity on the unselected panel.
  - Updated `FeatureSidebar.tsx`, `CommandPalette.tsx`, `DatabaseSidebar.tsx`, and `AppShell.tsx` context menus to route page selections directly to whichever panel (`Panel 1` or `Panel 2`) is currently selected.
  - Updated `docs/architecture/WORKSPACE_UX.md`.

## [0.8.0] - 2026-12-04

### Added
- **Split Screen Workspace (`single` | `horizontal` | `vertical`)**:
  - Added `useSplitViewStore` (`apps/web/src/stores/splitViewStore.ts`) supporting side-by-side (`Kiri & Kanan`) and stacked (`Atas & Bawah`) dual-page workspace layouts with resizable divider ratio (`25%–75%`, double-click reset).
  - Added `SplitPaneEmbedContext` (`SplitPaneContext.tsx`) and lazy-loaded `SplitPanePageRenderer.tsx` so any of the 13 app pages can run independently inside Panel 2 without duplicating sidebars or headers.
  - Added Split Screen mode switcher in `TopHeader.tsx`, Pane 2 page selector (`CustomSelect`), Swap Panes button, orientation toggle, and close button in `AppShell.tsx`.
  - Added Split Screen actions to `CommandPalette.tsx`, `AppShell.tsx` Workspace Context Menu, and `DatabaseSidebar.tsx` ("Buka di Split Panel 2").
- Updated `docs/architecture/WORKSPACE_UX.md`.

## [0.7.1] - 2026-12-04

### Added
- **Mobile Long-Press Context Menu & Global Non-Selectable UI**:
  - Disabled accidental text selection (`user-select: none`, `-webkit-touch-callout: none`) globally in `styles/index.css` while explicitly preserving selection inside `input`, `textarea`, `[contenteditable="true"]`, CodeMirror (`.cm-editor`), `<pre>`, and `.select-text` zones.
  - Added `apps/web/src/hooks/useLongPressContext.ts` to unify desktop right-click and mobile touch long-press (~420–440ms with >10px scroll cancellation and subtle haptic vibration).
  - Enabled long-press + right-click custom context menus across `DatabaseSidebar.tsx`, `DataBrowserPage.tsx`, `MongoDocumentViewer.tsx`, `RedisKeyBrowser.tsx`, and a global Workspace Quick Context Menu fallback in `AppShell.tsx`.
  - Updated `CustomContextMenu.tsx` outside-dismiss listener to `pointerdown` for instant touch dismissal on mobile.

## [0.7.0] - 2026-12-04

### Added
- **Command Palette (`Ctrl/Cmd + K`) & Keyboard Shortcuts**:
  - Added `CommandPalette.tsx` (`useCommandPaletteStore`) searchable across all 14 pages, SQL tables, MongoDB collections, Redis keys, and quick actions, plus a header search trigger in `TopHeader.tsx`.
  - Added `KeyboardShortcutsModal.tsx` (`Shift + ?`) and global shortcuts (`Ctrl/Cmd + B` left sidebar, `Ctrl/Cmd + \` right sidebar, `Ctrl/Cmd + Enter` run active SQL tab).
- **Custom Context Menus (`CustomContextMenu.tsx`)**:
  - Portal-based custom right-click menu integrated into `DatabaseSidebar.tsx` (browse data, inspect metadata, open structure, open query, copy object name) and `DataBrowserPage.tsx` SQL grid (edit row, inspect JSON, filter by cell value, copy cell/row, delete row).
- **Resizable Split Panes & Sidebars**:
  - Added `ResizableSplitPane.tsx` in `QueryEditorPage.tsx` for dragging vertical height between the CodeMirror SQL editor and result/history panel.
  - Added desktop edge drag-resize handles (`leftWidth` / `rightWidth`) to `DatabaseSidebar.tsx` and `FeatureSidebar.tsx` with double-click reset.
- **NoSQL Document Viewer & Redis Key Browser (`features/document-viewer/`)**:
  - Added `MongoDocumentViewer.tsx` (pretty/compact JSON, filter query, insert/edit/delete JSON documents) and `RedisKeyBrowser.tsx` (key type filter, TTL editor, value inspector/editor, add/delete keys) plus MongoDB & Redis nodes in `mockDatabaseTree.ts`.
  - Integrated engine mode switching (`SQL`, `MongoDB`, `Redis`) in `DataBrowserPage.tsx` and `ExplorerPage.tsx`.
- Added `docs/architecture/WORKSPACE_UX.md`.

## [0.6.0] - 2026-12-04

### Added
- Completed full-custom interactive implementations for all 8 remaining pages:
  - **Structure Manager (`/structure`)**: Create table, add/drop columns, `@dnd-kit` drag-and-drop column reordering, indexes, and foreign key views.
  - **Users & Permissions (`/users`)**: Database user list (TanStack Table v9), interactive privilege matrix (`CustomCheckbox`), add/drop user modals.
  - **Import & Export (`/import-export`)**: Export wizard (`SQL`, `CSV`, `JSON`, `TSV`), table multi-select, progress bar, and drag-and-drop import zone with format validation.
  - **Backup & Restore (`/backup`)**: Create backup, checksum verification, restore `ConfirmDialog`, and scheduled backup settings.
  - **Monitoring (`/monitoring`)**: CPU/memory/session metrics, active sessions with terminate `ConfirmDialog`, and severity-filtered error logs.
  - **Plugins (`/plugins`)**: Installed & directory tabs, compatibility/permission badges, enable/disable switches, and explicit permission approval install dialog.
  - **Settings (`/settings`)**: Live device/dark/light theme selector (`useThemeStore`), query timeout & row limits, storage path, and PRD Section 7 security toggles.
  - **About (`/about`)**: DataPro Community Edition metadata, architecture overview, and P0/P1/P2 database support matrix.

### Removed
- Removed temporary `SimplePageView.tsx` placeholder wrapper now that all 14 pages have full implementations.

## [0.5.0] - 2026-12-04

### Added
- Installed `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` for accessible drag-and-drop interactions.
- Added drag-and-drop tab reordering (`SortableQueryTab`) to **Query Workspace (`/query`)** and upgraded its query result grid to `@tanstack/react-table` v9 with client-side sorting.
- Upgraded **Data Browser (`/data-browser`)** to `@tanstack/react-table` v9 (`columnOrderingFeature`, `rowSortingFeature`, `rowPaginationFeature`, `rowSelectionFeature`) with `@dnd-kit` drag-and-drop column reordering and a **Reset Kolom** action.
- Added `docs/architecture/DND_AND_TABLES.md` and updated `README.md`.

## [0.4.0] - 2026-12-04

### Added
- Installed `@codemirror/lang-sql` for SQL syntax highlighting and schema autocomplete inside CodeMirror 6.
- Built full-custom UI primitives with zero native `<select>`, `<input type="checkbox">`, or browser `confirm`/`alert` dialogs:
  - `CustomSelect`, `CustomCheckbox`, `CustomSwitch`, `CustomTabs`, `CustomModal`, `ConfirmDialog`, and `CustomToastViewport` (`useToastStore`).
- Implemented 4 detailed, interactive feature pages:
  - **Connection Manager (`/connections`)**: Search, group tabs, engine filter, create/edit connection modal with Zod validation, simulated connection test & latency, connect/disconnect toggle, SSL switch, and destructive delete confirmation.
  - **Database Explorer (`/explorer`)**: Table selector, metadata overview strip, TanStack Table v9 columns & indexes views, foreign keys view, and copyable SQL DDL preview.
  - **Query Workspace (`/query`)**: Multi-tab CodeMirror SQL editor (`PostgreSQL`/`MySQL`/`SQLite` dialects), presets, SQL formatter, destructive query confirmation, result grid, CSV/JSON export, and query history.
  - **Data Browser (`/data-browser`)**: Table selector, column/operator filtering, sorting, custom pagination, multi-row selection with bulk delete, insert/edit modals, and JSON Document Viewer.
- Added `docs/architecture/CUSTOM_UI.md` and updated `README.md`.

## [0.3.0] - 2026-12-04

### Added
- Created reusable `SimplePageView` component (`apps/web/src/components/common/SimplePageView.tsx`) built on `AppShell`.
- Implemented all 12 remaining feature pages in their dedicated `apps/web/src/pages/*/` directories:
  - `ConnectionsPage` (`/connections`)
  - `ExplorerPage` (`/explorer`)
  - `QueryEditorPage` (`/query`)
  - `DataBrowserPage` (`/data-browser`)
  - `StructurePage` (`/structure`)
  - `UsersPage` (`/users`)
  - `ImportExportPage` (`/import-export`)
  - `BackupPage` (`/backup`)
  - `MonitoringPage` (`/monitoring`)
  - `PluginsPage` (`/plugins`)
  - `SettingsPage` (`/settings`)
  - `AboutPage` (`/about`)
- Registered all 14 routes in TanStack Router (`apps/web/src/router/index.tsx` & `routes.ts`).

### Changed
- Wired every item in `FeatureSidebar` to real TanStack Router `<Link>` routes with pathname-based active state highlighting (`useRouterState`).
- Updated `DashboardPage` Quick Actions to navigate to `/connections`, `/query`, and `/login`.
- Updated `docs/architecture/ROUTING.md` and `README.md` for `v0.3.0`.

## [0.2.0] - 2026-12-04

### Added
- Installed `motion` (`motion/react`) for smooth spring-based sidebar and accordion animations.
- Dual-sidebar navigation shell (`AppShell`, `useSidebarStore`, `useIsDesktop`):
  - **Left Sidebar (`DatabaseSidebar`)**: phpMyAdmin-style collapsible database explorer tree with dummy connections, databases, tables, views, icons, and search filter.
  - **Right Sidebar (`FeatureSidebar`)**: Feature/page picker aligned with PRD Section 6, theme switcher, and user profile/logout.
- `TopHeader` with directional arrow toggle (`ArrowRight` to open / `ArrowLeft` to close Left Sidebar) beside the page title and Hamburger (`Menu` / `X`) button on the right to toggle the Right Sidebar.
- VS Code-style push/resize layout on desktop (`>= 1024px`) and non-intrusive slide-over drawers on mobile (`< 1024px`).
- Added navigation architecture documentation (`docs/architecture/NAVIGATION.md`).

### Removed
- Removed notification bell icon from `TopHeader`.

## [0.1.0] - 2026-12-04

### Added
- Compressed official DataPro brand assets into lossless-grade WebP files (`datapro-logo-dark.webp`, `datapro-logo-light.webp`, `datapro-logo-horizontal-light.webp`, and `datapro-icon.webp`).
- Device-aware theme system (`useThemeStore` + `useDeviceTheme`) following `prefers-color-scheme` by default with live OS theme change listener and Tailwind v4 `.dark` variant.
- Login page (`/login`) featuring the theme-adaptive DataPro logo above a `username` & `password` form with Zod v4 validation and password visibility toggle.
- Simple monochrome Dashboard (`/`) with responsive sidebar/drawer, KPI summary cards, P0 connection overview, quick actions, and recent query activity table powered by TanStack Query, TanStack Table v9, Zustand, and Lucide icons.

### Removed
- Removed remaining Vite starter assets (`hero.png`, `react.svg`, `vite.svg`, `favicon.svg`, `icons.svg`), `ViteSetupPage.tsx`, and `App.css`.

### Changed
- Updated root route `/` from the Vite setup page to `DashboardPage` and added `/login` to the TanStack Router route tree.
- Updated `apps/web/index.html` favicon to `/images/datapro-icon.webp`.

## [0.0.1] - 2026-12-04

### Changed
- Removed all 155 temporary `ex.js` placeholder files across the repository.
- Configured npm Workspaces (`apps/*`, `packages/*`, `packages/adapters/*`) with dedicated `package.json` manifests.
- Moved root Vite template files (`src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.app.json`, `tsconfig.node.json`) into `apps/web/` and removed root `src/` and `public/`.
- Replaced root `README.md` with DataPro Admin Panel workspace documentation.

### Added
- Structured TanStack Router setup in `apps/web/src/router/` (`routes.ts`, `root.tsx`, `index.tsx`) with `/` rendering the initial Vite setup view and a 404 fallback route.
- `QueryClientProvider` and router integration in `apps/web/src/app/App.tsx`.
- Minimal Fastify 5 bootstrap in `apps/server/src/` with `/api/v1/system/health`.
- Shared configuration baselines in `configs/typescript/base.json`, `configs/eslint/base.config.mjs`, and `configs/vitest/base.config.ts`.
- Documentation for versioning policy (`docs/development/VERSIONING.md`), workspace structure (`docs/development/WORKSPACE_STRUCTURE.md`), and frontend routing (`docs/architecture/ROUTING.md`).

### Security
- Updated `.gitignore` to exclude runtime files under `storage/*/*` (while preserving folder structure via `.gitkeep`).
