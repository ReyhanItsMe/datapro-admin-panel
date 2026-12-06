# Dual-Sidebar Navigation Architecture

**Updated for:** `v0.2.0`

DataPro Admin Panel uses an asymmetric dual-sidebar workspace shell (`apps/web/src/layouts/AppShell.tsx`) powered by `motion/react`, `zustand`, and `lucide-react`.

## Components

- `apps/web/src/components/sidebar/DatabaseSidebar.tsx` — **Left Sidebar**: phpMyAdmin-style collapsible tree of database connections, databases, tables, and views (currently backed by dummy data in `apps/web/src/features/database-explorer/mockDatabaseTree.ts`). Supports instant search filtering and smooth open/close accordion animations.
- `apps/web/src/components/sidebar/FeatureSidebar.tsx` — **Right Sidebar**: Feature & page navigator aligned with PRD Section 6 (`Dashboard`, `Koneksi`, `Database Explorer`, `Query Workspace`, `Data Browser`, `Structure Manager`, `Table Editor`, `Schema Diff`, `Users & Permissions`, `Import & Export`, `Backup & Restore`, `Monitoring`, `Plugins`, `Pengaturan`, `Halaman Login`), plus theme selector and user profile.
- `apps/web/src/components/header/TopHeader.tsx` — **Top Header**:
  - **Left** (beside page title): Directional arrow toggle (`ArrowRight` when Left Sidebar is closed to open it; `ArrowLeft` when open to close it).
  - **Right**: Device/theme toggle and Hamburger (`Menu` / `X`) toggle for the Right Sidebar (notification icon removed).
- `apps/web/src/stores/sidebarStore.ts` & `apps/web/src/hooks/useIsDesktop.ts` — Manages responsive dual-sidebar state.

## Responsive Behavior

| Breakpoint | Left & Right Sidebar Behavior |
| --- | --- |
| **Desktop (`>= 1024px`)** | Sidebars dock inline and smoothly resize/push the center workspace like VS Code. |
| **Mobile (`< 1024px`)** | Sidebars slide in as overlay drawers above a dimmed backdrop without pushing or distorting the page layout. |
