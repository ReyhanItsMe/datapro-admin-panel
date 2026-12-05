# Workspace UX Architecture (`v0.7.0`)

Dokumen ini menjelaskan fitur produktivitas workspace dan dukungan NoSQL frontend yang diimplementasikan pada DataPro Admin Panel `v0.7.0`.

## 1. Command Palette & Keyboard Shortcuts
- **Store:** `apps/web/src/stores/commandPaletteStore.ts`
- **Komponen:**
  - `apps/web/src/components/navigation/CommandPalette.tsx`
  - `apps/web/src/components/dialogs/KeyboardShortcutsModal.tsx`
  - Listener global di `apps/web/src/layouts/RootLayout.tsx`
- **Pintasan Aktif:**
  - `Ctrl/Cmd + K` — Buka/tutup Command Palette (mencari halaman, objek SQL/MongoDB/Redis, dan aksi cepat).
  - `Ctrl/Cmd + B` — Toggle sidebar database kiri.
  - `Ctrl/Cmd + \` — Toggle sidebar fitur kanan.
  - `Ctrl/Cmd + Enter` — Jalankan SQL pada tab aktif di `QueryEditorPage`.
  - `Shift + ?` — Buka dialog daftar pintasan keyboard (non-aktif saat fokus di input/CodeMirror).

## 2. Custom Context Menus
- **Komponen:** `apps/web/src/components/navigation/CustomContextMenu.tsx`
- Menggunakan `createPortal` + `Motion` dengan *viewport boundary clamping* agar menu tidak terpotong di tepi layar.
- Terhubung pada:
  - `DatabaseSidebar.tsx`: Klik kanan koneksi, database, tabel, view, koleksi MongoDB, atau key Redis.
  - `DataBrowserPage.tsx`: Klik kanan sel/baris SQL untuk edit cepat, inspect JSON, filter dengan nilai sel, salin nilai, atau hapus baris.

## 3. Resizable Panels
- **Vertical Split Pane:** `apps/web/src/components/common/ResizableSplitPane.tsx` dipakai di `QueryEditorPage.tsx` (mendukung drag pointer + keyboard arrow + double-click reset).
- **Desktop Sidebar Resizing:** `DatabaseSidebar.tsx` dan `FeatureSidebar.tsx` memiliki handle tepi untuk mengatur `leftWidth` (`220–420px`) dan `rightWidth` (`230–380px`) di `sidebarStore.ts`.

## 4. NoSQL Document Viewer & Redis Key Browser
- **Direktori:** `apps/web/src/features/document-viewer/`
  - `mockNoSqlData.ts` — Dataset contoh koleksi MongoDB (`events`, `user_sessions`) dan key Redis (`STRING`, `HASH`, `LIST`, `ZSET`).
  - `MongoDocumentViewer.tsx` — Viewer/editor dokumen JSON dengan mode Pretty/Compact, filter, validasi JSON, serta modal insert/edit/hapus.
  - `RedisKeyBrowser.tsx` — Pencarian key, filter tipe, inspeksi/edit TTL dan value, serta tambah/hapus key.
- Terintegrasi otomatis pada `DataBrowserPage.tsx` dan `ExplorerPage.tsx` sesuai `selectedEngineKind` (`sql` | `mongodb` | `redis`) dari `DatabaseSidebar` atau `CommandPalette`.
