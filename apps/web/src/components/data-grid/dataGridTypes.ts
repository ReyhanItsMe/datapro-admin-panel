/**
 * Tipe untuk komponen Data Grid yang dapat dipakai ulang.
 *
 * Dipisah dari `DataGrid.tsx` supaya file komponen hanya mengekspor komponen
 * (aturan lint `react-refresh/only-export-components`).
 */

export type DataGridSortDirection = 'asc' | 'desc'

export interface DataGridSortState {
  columnId: string
  direction: DataGridSortDirection
}

export type DataGridDensity = 'compact' | 'comfortable'

export type DataGridAlign = 'left' | 'right' | 'center'

export interface DataGridColumn<TRow> {
  /** Identitas kolom; dipakai untuk sorting, filter, dan React key. */
  id: string
  /** Judul kolom yang tampil di header. */
  header: string
  /** Keterangan kecil di bawah judul (mis. tipe data `INTEGER`). */
  caption?: string
  /** Mengambil nilai mentah dari baris — dipakai sorting & filter. */
  accessor?: (row: TRow) => unknown
  /** Render khusus untuk sel; default memakai `formatGridCell(accessor(row))`. */
  render?: (row: TRow) => React.ReactNode
  /** Kolom bisa diklik untuk mengurutkan. Default `true` bila `accessor` ada. */
  sortable?: boolean
  /** Sertakan nilai kolom ini saat pencarian teks. Default `true`. */
  searchable?: boolean
  align?: DataGridAlign
  /** Lebar tetap (mis. `'160px'`) atau `undefined` agar mengikuti isi. */
  width?: string
  /** Sembunyikan kolom (mis. kolom teknis) tanpa membuang definisinya. */
  hidden?: boolean
}
