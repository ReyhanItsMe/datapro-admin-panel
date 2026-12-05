# Workspace UX Architecture (`v0.9.1`)

Dokumen ini menjelaskan fitur produktivitas workspace, dukungan NoSQL frontend, kontrol sentuh mobile, dan Split Screen pada DataPro Admin Panel.

## 1. Command Palette & Keyboard Shortcuts (`v0.7.0`)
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

## 2. Custom Context Menus & Mobile Long-Press (`v0.7.1`)
- **Komponen & Hook:**
  - `apps/web/src/components/navigation/CustomContextMenu.tsx` (portal + animasi Motion + *viewport boundary clamping* + `pointerdown` outside-dismiss untuk mobile).
  - `apps/web/src/hooks/useLongPressContext.ts` — menyatukan event klik kanan desktop (`contextmenu`) dan tekan-tahan layar HP (`pointerType === 'touch'`, ~420ms, otomatis batal jika user menggeser jari >10px untuk scroll, plus haptic `navigator.vibrate(12)`).
- **Non-Selectable UI & Pengecualian (`apps/web/src/styles/index.css`):**
  - `body` menerapkan `user-select: none` dan `-webkit-touch-callout: none` agar antarmuka tidak terseleksi saat disentuh/ditahan di HP.
  - Seleksi teks tetap aktif penuh pada `input`, `textarea`, `[contenteditable="true"]`, CodeMirror (`.cm-editor`), `<pre>`, dan `.select-text`.
- **Cakupan Context Menu:**
  - `DatabaseSidebar.tsx`, `DataBrowserPage.tsx`, `MongoDocumentViewer.tsx`, `RedisKeyBrowser.tsx` (`data-context-zone="custom"`), serta fallback **Workspace Quick Context Menu** di `AppShell.tsx` untuk area umum non-selektif.

## 3. Resizable Panels & Batas Minimum/Maksimum (`v0.7.0`, `v0.9.1`)
- **Vertical Split Pane:** `apps/web/src/components/common/ResizableSplitPane.tsx` dipakai di `QueryEditorPage.tsx` (mendukung drag pointer + keyboard arrow + double-click reset). Saat mencapai batas minimal (`140px`) atau maksimal (`520px`), sistem menampilkan notifikasi *custom toast* (`useToastStore`) sekali per sentuhan batas.
- **Desktop Sidebar Resizing:** `DatabaseSidebar.tsx` (`220–420px`) dan `FeatureSidebar.tsx` (`230–380px`) memiliki handle tepi di `sidebarStore.ts` dan memunculkan *custom toast alert* saat lebar menyentuh batas minimal atau maksimal.

## 4. NoSQL Document Viewer & Redis Key Browser (`v0.7.0`)
- **Direktori:** `apps/web/src/features/document-viewer/`
  - `mockNoSqlData.ts` — Dataset contoh koleksi MongoDB (`events`, `user_sessions`) dan key Redis (`STRING`, `HASH`, `LIST`, `ZSET`).
  - `MongoDocumentViewer.tsx` — Viewer/editor dokumen JSON dengan mode Pretty/Compact, filter, validasi JSON, serta modal insert/edit/hapus.
  - `RedisKeyBrowser.tsx` — Pencarian key, filter tipe, inspeksi/edit TTL dan value, serta tambah/hapus key.
- Terintegrasi otomatis pada `DataBrowserPage.tsx` dan `ExplorerPage.tsx` sesuai `selectedEngineKind` (`sql` | `mongodb` | `redis`) dari `DatabaseSidebar` atau `CommandPalette`.

## 5. Split Screen Workspace (`v0.8.0` – `v0.9.1`)
- **Store:** `apps/web/src/stores/splitViewStore.ts` (`mode`: `'single' | 'horizontal' | 'vertical'`, `activePane`: `1 | 2`, `secondaryRoute`, `ratio` `0.25–0.75`, `pickerOpen`).
- **Desktop Mode Only (`v0.9.1`):** Split Screen dinonaktifkan pada layar mobile (`< 1024px`) baik di `AppShell.tsx`, `TopHeader.tsx`, `CommandPalette.tsx`, `DatabaseSidebar.tsx`, maupun `FeatureSidebar.tsx`, dan aktif penuh pada viewport desktop atau browser mobile yang beralih ke *Desktop Site* (`useIsDesktop()`).
- **Batas Ukuran Minimum & Alert Limit (`v0.9.1`):** `AppShell.tsx` mengukur kontainer split dengan `ResizeObserver` untuk menegakkan batas minimum per panel (`340px` lebar pada mode horizontal, `220px` tinggi pada mode vertikal; beradaptasi aman hingga `45%` ruang tersedia jika kedua sidebar dibuka bersamaan) serta memunculkan notifikasi *custom toast* saat divider mencapai batas minimum/maksimum.
- **Arsitektur Embed Tanpa Duplikasi Shell:**
  - `apps/web/src/components/common/SplitPaneContext.tsx` menyediakan `SplitPaneEmbedContext`.
  - `apps/web/src/components/common/SplitPanePageRenderer.tsx` memuat halaman Panel 2 secara *lazy* (`React.lazy` + `Suspense`) di dalam `SplitPaneEmbedContext.Provider value={true}`.
  - Saat `useIsEmbeddedPane() === true`, `AppShell` hanya merender konten halaman tanpa menggandakan dual sidebar maupun `TopHeader`.
- **Pola Fokus Ala MT Manager (`v0.8.1`):**
  - Mengetuk/mengklik area Panel 1 atau Panel 2 menetapkan `activePane` (`1` atau `2`) tanpa dropdown select.
  - Panel yang aktif menampilkan **shadow luar** pada Light Mode dan **glow** pada Dark Mode (`z-20`), sementara panel yang tidak dipilih direduksi (`opacity-75`).
  - Memilih halaman tujuan dilakukan via `SplitPagePickerModal.tsx` (tombol **Pilih Halaman** pada panel atau menu konteks) maupun langsung dari `FeatureSidebar.tsx` (dilengkapi indikator target `P1 | P2`), `CommandPalette.tsx`, dan `DatabaseSidebar.tsx`.
