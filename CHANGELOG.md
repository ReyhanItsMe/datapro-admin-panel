# Changelog

All notable changes to **DataPro Admin Panel** are documented in this file.

The format follows [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH` (`x.*.*`, `*.x.*`, `*.*.x`).  
Per project policy, **every update** (`x.*.*`, `*.x.*`, or `*.*.x`) must update this changelog and the relevant files in `docs/`.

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
