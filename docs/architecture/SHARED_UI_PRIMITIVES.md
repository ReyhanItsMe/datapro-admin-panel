# Primitif UI Bersama: Data Grid & Ikon Engine

**Ditambahkan pada:** `v0.26.0` · **Mulai dipakai pada:** `v0.27.0`

Dokumen ini mencatat dua primitif bersama: Data Grid (sudah dipasang di tiga halaman) dan ikon engine (masih disimpan untuk pemakaian berikutnya).

## 0. Peta Pemakaian Data Grid

| Halaman | Status | Catatan |
| --- | --- | --- |
| `/monitoring` — tab **Active Sessions** | ✅ **dipakai** (`v0.27.0`) | Menggantikan `<table>` manual; density `compact`, sorting per kolom, kolom `Query/Command` tetap truncate |
| `/users` — daftar user database | ✅ **dipakai** (`v0.27.0`) | Sorting username/host/role/status, badge role & status dipertahankan, tombol *Hak Akses* + hapus dipasang lewat `renderRowActions` |
| `/import-export` — preview file (5 baris) | ✅ **dipakai** (`v0.27.0`) | Kolom dinamis dari header file, tetap `max-w-[160px] truncate`, sel bisa diurutkan |
| `/data-browser` — grid data tabel | ⏳ kandidat | Masih memakai TanStack Table + drag-urut kolom (`dnd-kit`), context menu sel, dan editing inline. Perlu tambahan kemampuan dulu (reorder kolom, context menu) sebelum bisa pindah |
| `/table-editor` — grid baris & kolom | ⏳ kandidat | Butuh kolom aksi baris (edit/hapus) + badge `PK` yang sudah didukung, tetapi juga butuh kontrol paginasi server-side miliknya sendiri — bisa dipindah setelah Data Browser |
| `/query` — hasil query | ⏳ kandidat | Kolom dinamis dari result-set + ekspor CSV; DataGrid sudah mendukung kolom dinamis, tinggal disambungkan |
| `/explorer` — tab Columns/Indexes/FK | ⏳ kandidat | Tiga tabel kecil dengan cell renderer khusus; cocok dipindah setelah halaman lain stabil |
| `/structure`, `/dashboard` | ❌ tidak dipakai | Struktur berupa kartu/akordeon, bukan tabel data |

Prinsipnya: **jangan pindahkan tabel yang punya fitur interaktif khas** (drag-urut kolom, context menu, editing inline) sampai DataGrid memang mendukungnya. Untuk daftar read-only, migrasi langsung memberi sorting, empty state, dan paginasi gratis.

## 1. Data Grid (`apps/web/src/components/data-grid/`)

Fondasi tabel data generik agar Data Browser, Table Editor, dan hasil query tidak berakhir dengan tiga implementasi tabel yang berbeda.

| Berkas | Isi |
| --- | --- |
| `dataGridTypes.ts` | `DataGridColumn<TRow>`, `DataGridSortState`, `DataGridDensity`, `DataGridAlign` |
| `dataGridModel.ts` | Logika murni: `compareGridValues`, `nextSortState`, `sortGridRows`, `filterGridRows`, `paginateGridRows`, `formatGridCell`, `describeGridPage`, `canGoToPreviousPage`, `canGoToNextPage`, `DATA_GRID_PAGE_SIZES` |
| `useDataGrid.ts` | Hook state siap pakai (sorting + pencarian + paginasi sisi klien) |
| `DataGrid.tsx` | Komponen presentasional: header sticky, sorting 3 status (asc → desc → tanpa), caption tipe di header, checkbox pilihan baris, skeleton loading, empty & error state, kolom aksi, footer paginasi |
| `dataGridModel.test.ts` | **18 test** untuk seluruh logika model |

### Contoh pemakaian (belum aktif)

```tsx
import { DataGrid } from '../../components/data-grid/DataGrid'
import { useDataGrid } from '../../components/data-grid/useDataGrid'
import type { DataGridColumn } from '../../components/data-grid/dataGridTypes'

const columns: DataGridColumn<UserRow>[] = [
  { id: 'id', header: 'ID', caption: 'INTEGER', accessor: (r) => r.id, align: 'right' },
  { id: 'email', header: 'Email', accessor: (r) => r.email },
  { id: 'role', header: 'Role', accessor: (r) => r.role },
]

const grid = useDataGrid({ rows, columns })

<DataGrid
  columns={columns}
  rows={grid.rows}
  getRowId={(row) => String(row.id)}
  sort={grid.sort}
  onSortChange={grid.onSortChange}
  pagination={{
    page: grid.page,
    pageCount: grid.pageCount,
    total: grid.total,
    pageSize: grid.pageSize,
    unfilteredTotal: grid.unfilteredTotal,
    onPageChange: grid.setPage,
    pageSizeOptions: grid.pageSizeOptions,
    onPageSizeChange: grid.onPageSizeChange,
  }}
/>
```

Catatan desain:

- **Dua mode sorting.** Tanpa `onSortChange`, komponen mengurutkan barisnya sendiri (cukup untuk
  daftar yang sudah dimuat penuh seperti `/users` dan Active Sessions). Dengan `sort` + `onSortChange`,
  sorting sepenuhnya milik pemanggil — dipakai saat paging/memfilter dilakukan server (Table Editor).
- **Pagination opsional.** Footer paginasi hanya muncul bila prop `pagination` dikirim.
- **Tanpa ketergantungan baru.** Hanya `lucide-react` + Tailwind, mengikuti token warna aplikasi (`neutral-*`, `dark:bg-[#121212]`).
- **Aksesibilitas dasar.** `aria-sort` di header, `aria-label` pada checkbox dan select ukuran halaman, tombol navigasi `disabled` di ujung rentang.
- **Dipakai mulai `v0.27.0`** di `/monitoring` (Active Sessions), `/users`, dan preview file `/import-export`. Data Browser, Table Editor, hasil query, dan tab Explorer menyusul (lihat tabel peta pemakaian di atas).

## 2. Ikon Engine (`apps/web/public/icons/` + `EngineIcon.tsx`)

- **Aset statis** di `apps/web/public/icons/`: `mariadb.svg`, `mysql.svg`, `postgresql.svg`, `sqlite.svg`, `mongodb.svg`, `redis.svg`, `app-icon.svg`, `favicon.svg`. Semua SVG 48×48 (favicon 32×32), tanpa dependensi eksternal, aman dipakai di `<img src="/icons/mysql.svg">`.
- **Komponen** `apps/web/src/components/common/EngineIcon.tsx`: `<EngineIcon engine="mariadb" size={16} />` — SVG inline (tidak ada request jaringan, tetap tampil di preview sandbox), otomatis jatuh ke glyph database generik untuk engine tak dikenal. **Belum dipakai halaman mana pun** — kandidat terdekat: badge engine di daftar koneksi, sidebar database, dan dialog koneksi.

```tsx
import { EngineIcon } from '../../components/common/EngineIcon'

<EngineIcon engine={connection.engine} size={14} className="shrink-0" />
```

Ikon ini juga bisa dipakai sebagai pengganti teks badge engine pada daftar koneksi, sidebar database, dan dialog koneksi saat desainnya diperbarui.
