/**
 * Logika murni Data Grid: sorting, pencarian, paginasi, dan format sel.
 * Semua fungsi di sini bebas DOM sehingga mudah diuji (`dataGridModel.test.ts`).
 */

import type {
  DataGridColumn,
  DataGridSortDirection,
  DataGridSortState,
} from './dataGridTypes'

export interface DataGridPage<TRow> {
  /** Baris pada halaman ini (readonly agar aman dipakai komponen presentasional). */
  rows: readonly TRow[]
  page: number
  pageSize: number
  pageCount: number
  total: number
  /** Jumlah baris sebelum filter pencarian (untuk menampilkan "x dari y"). */
  unfilteredTotal: number
}

export const DATA_GRID_PAGE_SIZES = [25, 50, 100, 250] as const

function toComparable(value: unknown): number | string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (value instanceof Date) return value.getTime()

  const text = String(value).trim()
  if (text === '') return null

  // Angka dalam bentuk string (umum pada driver SQL) tetap diurutkan numerik.
  const asNumber = Number(text)
  if (!Number.isNaN(asNumber) && /^-?\d+(?:[.,]\d+)?$/u.test(text)) {
    return asNumber
  }

  const asDate = Date.parse(text)
  if (!Number.isNaN(asDate) && /^\d{4}-\d{2}-\d{2}/u.test(text)) return asDate

  return text.toLowerCase()
}

/** Pembanding nilai sel: null selalu di akhir, angka & tanggal dibandingkan semantik. */
export function compareGridValues(a: unknown, b: unknown): number {
  const left = toComparable(a)
  const right = toComparable(b)

  if (left === null && right === null) return 0
  if (left === null) return 1
  if (right === null) return -1

  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }

  return String(left).localeCompare(String(right), 'id-ID', {
    numeric: true,
    sensitivity: 'base',
  })
}

/**
 * Siklus urutan saat header diklik: `asc` → `desc` → tanpa sorting.
 */
export function nextSortState(
  current: DataGridSortState | null,
  columnId: string,
): DataGridSortState | null {
  if (!current || current.columnId !== columnId) {
    return { columnId, direction: 'asc' }
  }
  if (current.direction === 'asc') {
    return { columnId, direction: 'desc' }
  }
  return null
}

export function sortGridRows<TRow>(
  rows: readonly TRow[],
  sort: DataGridSortState | null,
  columns: readonly DataGridColumn<TRow>[],
): TRow[] {
  if (!sort) return [...rows]

  const column = columns.find((entry) => entry.id === sort.columnId)
  if (!column?.accessor) return [...rows]

  const direction: DataGridSortDirection = sort.direction
  const accessor = column.accessor

  return [...rows].sort((a, b) => {
    const result = compareGridValues(accessor(a), accessor(b))
    return direction === 'asc' ? result : -result
  })
}

export function filterGridRows<TRow>(
  rows: readonly TRow[],
  columns: readonly DataGridColumn<TRow>[],
  query: string,
): TRow[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return [...rows]

  const searchable = columns.filter(
    (column) => column.searchable !== false && column.accessor,
  )
  if (searchable.length === 0) return [...rows]

  return rows.filter((row) =>
    searchable.some((column) => {
      const value = column.accessor?.(row)
      if (value === null || value === undefined) return false
      return String(value).toLowerCase().includes(needle)
    }),
  )
}

export function paginateGridRows<TRow>(
  rows: readonly TRow[],
  page: number,
  pageSize: number,
  unfilteredTotal = rows.length,
): DataGridPage<TRow> {
  const safePageSize = pageSize > 0 ? Math.floor(pageSize) : DATA_GRID_PAGE_SIZES[0]
  const total = rows.length
  const pageCount = Math.max(1, Math.ceil(total / safePageSize))
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), pageCount)
  const start = (safePage - 1) * safePageSize

  return {
    rows: rows.slice(start, start + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    pageCount,
    total,
    unfilteredTotal,
  }
}

/** Format nilai sel untuk tampilan: null → `—`, boolean → `true`/`false`, objek → JSON. */
export function formatGridCell(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}

/** Ringkasan kaki tabel, mis. `Menampilkan 1–50 dari 128 baris`. */
export function describeGridPage<TRow>(page: DataGridPage<TRow>): string {
  if (page.total === 0) return 'Tidak ada baris untuk ditampilkan'
  const start = (page.page - 1) * page.pageSize + 1
  const end = Math.min(page.page * page.pageSize, page.total)
  const filtered = page.unfilteredTotal !== page.total ? ` dari ${page.unfilteredTotal}` : ''
  return `Menampilkan ${start}–${end} dari ${page.total}${filtered} baris`
}

/** Apakah tombol "Sebelumnya" aktif. */
export function canGoToPreviousPage(page: number): boolean {
  return page > 1
}

/** Apakah tombol "Berikutnya" aktif. */
export function canGoToNextPage(page: number, pageCount: number): boolean {
  return page < pageCount
}
