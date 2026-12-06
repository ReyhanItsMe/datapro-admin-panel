# Frontend Routing Architecture

**Updated for:** `v0.3.0`

Frontend routing in `apps/web` is powered by `@tanstack/react-router` (code-based route tree with full TypeScript registration).

## File Structure

- `apps/web/src/router/routes.ts` — Central route path registry (`ROUTES`) aligned with PRD Section 6 and all directories under `apps/web/src/pages/`.
- `apps/web/src/router/root.tsx` — Root route (`rootRoute`) wired to `RootLayout` and `NotFoundView`.
- `apps/web/src/layouts/RootLayout.tsx` — Root shell rendering `<Outlet />`.
- `apps/web/src/components/common/NotFoundView.tsx` — 404 fallback component with link back to `/`.
- `apps/web/src/router/index.tsx` — Route tree assembly (`routeTree`), router instance (`router`), and `@tanstack/react-router` module `Register` augmentation.

## Active Routes (`v0.25.0`)
All 16 routes (14 halaman PRD + `Table Editor` & `Schema Diff`) use `lazyRouteComponent` code-splitting and `requireAuthSession` (`beforeLoad`) UX route guarding (except `/login`).

| Path | Component | File |
| --- | --- | --- |
| `/` | `DashboardPage` | `apps/web/src/pages/dashboard/DashboardPage.tsx` |
| `/login` | `LoginPage` | `apps/web/src/pages/login/LoginPage.tsx` |
| `/connections` | `ConnectionsPage` | `apps/web/src/pages/connections/ConnectionsPage.tsx` |
| `/explorer` | `ExplorerPage` | `apps/web/src/pages/explorer/ExplorerPage.tsx` |
| `/query` | `QueryEditorPage` | `apps/web/src/pages/query-editor/QueryEditorPage.tsx` |
| `/data-browser` | `DataBrowserPage` | `apps/web/src/pages/data-browser/DataBrowserPage.tsx` |
| `/structure` | `StructurePage` | `apps/web/src/pages/structure/StructurePage.tsx` |
| `/table-editor` | `TableEditorPage` | `apps/web/src/pages/table-editor/TableEditorPage.tsx` |
| `/schema-diff` | `SchemaDiffPage` | `apps/web/src/pages/schema-diff/SchemaDiffPage.tsx` |
| `/users` | `UsersPage` | `apps/web/src/pages/users/UsersPage.tsx` |
| `/import-export` | `ImportExportPage` | `apps/web/src/pages/import-export/ImportExportPage.tsx` |
| `/backup` | `BackupPage` | `apps/web/src/pages/backup/BackupPage.tsx` |
| `/monitoring` | `MonitoringPage` | `apps/web/src/pages/monitoring/MonitoringPage.tsx` |
| `/plugins` | `PluginsPage` | `apps/web/src/pages/plugins/PluginsPage.tsx` |
| `/settings` | `SettingsPage` | `apps/web/src/pages/settings/SettingsPage.tsx` |
| `/about` | `AboutPage` | `apps/web/src/pages/about/AboutPage.tsx` |
| `*` (fallback) | `NotFoundView` | `apps/web/src/components/common/NotFoundView.tsx` |
