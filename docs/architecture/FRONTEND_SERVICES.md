# Frontend Services, Persistence & Testing (`v0.9.0`)

Dokumen ini menjelaskan lapisan kesiapan integrasi backend pada `apps/web` sebelum menyambungkan server Fastify 5.

## 1. API Types & HTTP Client
- **Kontrak DTO (`apps/web/src/types/api.ts`):** Mencakup payload standar PRD Section 14 (`SystemHealthDto`, `AuthSessionDto`, `ConnectionProfileDto`, `DatabaseTreeConnectionDto`, `TableMetadataDto`, `QueryExecuteResultDto`, `BackupSnapshotDto`, `MonitoringSnapshotDto`, `PluginManifestDto`, `AppSettingsDto`).
- **HTTP Client (`apps/web/src/services/apiClient.ts`):**
  - Base path: `/api/v1` (otomatis diproksi Vite ke `http://127.0.0.1:8080` pada mode development).
  - Mengirim `credentials: 'include'` untuk cookie sesi `HttpOnly`.
  - Menyisipkan `X-CSRF-Token` pada method mutasi (`POST`, `PUT`, `PATCH`, `DELETE`).
  - Menormalisasi error ke `ApiClientError` dan memicu `unauthorizedHandler` pada status `401` (terhubung ke `App.tsx` untuk sign-out dan redirect ke `/login`).
- **Service Wrapper & Query Keys:** `apps/web/src/services/dataproService.ts` dan `apps/web/src/services/queryKeys.ts`.

## 2. State Persistence (`localStorage`)
- Menggunakan helper aman `apps/web/src/stores/persistStorage.ts` agar tetap aman di lingkungan Node/Vitest maupun browser.
- Store yang persisten:
  - `authStore.ts` (`datapro.auth.v1`)
  - `themeStore.ts` (`datapro.theme.v1`)
  - `sidebarStore.ts` (`datapro.sidebar.v1`)
  - `splitViewStore.ts` (`datapro.splitview.v1`)
  - `connectionStore.ts` (`datapro.connections.v1`)
  - `queryWorkspaceStore.ts` (`datapro.query-workspace.v1`)

## 3. Code-Splitting & Auth UX Guard
- `apps/web/src/router/index.tsx` menggunakan `lazyRouteComponent` di seluruh 14 rute agar bundle terpecah per halaman.
- Rute terproteksi memakai `beforeLoad: requireAuthSession` (redirect ke `/login` saat `isAuthenticated === false`), dengan fallback `<Suspense>` di `RootLayout.tsx`.

## 4. Unit Testing (`Vitest`)
- Dijalankan via `npm test` (`configs/vitest/base.config.ts`).
- Mencakup validasi skema Zod (`loginSchema.test.ts`, `connectionSchema.test.ts`), HTTP client (`apiClient.test.ts`), dan Zustand stores (`splitViewStore.test.ts`, `authStore.test.ts`).
