import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Inbox,
} from 'lucide-react'
import { useState } from 'react'
import {
  describeGridPage,
  formatGridCell,
  nextSortState,
  sortGridRows,
} from './dataGridModel'
import type {
  DataGridColumn,
  DataGridDensity,
  DataGridSortState,
} from './dataGridTypes'

export interface DataGridPaginationProps {
  page: number
  pageCount: number
  total: number
  pageSize: number
  unfilteredTotal?: number
  onPageChange: (page: number) => void
  pageSizeOptions?: readonly number[]
  onPageSizeChange?: (pageSize: number) => void
}

export interface DataGridProps<TRow> {
  columns: readonly DataGridColumn<TRow>[]
  rows: readonly TRow[]
  /** Kunci stabil per baris (mis. primary key). Default: indeks baris. */
  getRowId?: (row: TRow, index: number) => string
  /**
   * Sorting terkendali: kirim `sort` + `onSortChange` bila pemanggil sudah
   * memilikinya (mis. paging server-side, seperti Table Editor). Bila hanya
   * `onSortChange` dikosongkan, DataGrid mengurutkan `rows` sendiri
   * (mode tak-terkendali, cukup untuk daftar yang sudah dimuat penuh).
   */
  sort?: DataGridSortState | null
  onSortChange?: (sort: DataGridSortState | null) => void
  loading?: boolean
  error?: string
  emptyTitle?: string
  emptyDescription?: string
  density?: DataGridDensity
  /** Baris bisa dipilih lewat checkbox (butuh `selectedIds` + `onSelectionChange`). */
  selectedIds?: readonly string[]
  onSelectionChange?: (ids: string[]) => void
  onRowClick?: (row: TRow) => void
  pagination?: DataGridPaginationProps
  /** Aksi tambahan per baris (tombol ikon kecil). */
  renderRowActions?: (row: TRow) => React.ReactNode
  /** Kelas tambahan untuk kontainer luar. */
  className?: string
}

const DENSITY_CLASSES: Record<DataGridDensity, string> = {
  compact: 'px-3 py-1.5',
  comfortable: 'px-3 py-2.5',
}

const ALIGN_CLASSES: Record<
  NonNullable<DataGridColumn<unknown>['align']>,
  string
> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
}

function SortIndicator({
  active,
  direction,
}: {
  active: boolean
  direction: DataGridSortState['direction'] | null
}) {
  if (!active) {
    return <ChevronsUpDown className="h-3 w-3 text-neutral-400" />
  }
  return direction === 'asc' ? (
    <ChevronUp className="h-3 w-3 text-neutral-900 dark:text-neutral-100" />
  ) : (
    <ChevronDown className="h-3 w-3 text-neutral-900 dark:text-neutral-100" />
  )
}

/**
 * Tabel data generik: header sticky + sortable, pencarian dikelola pemanggil,
 * baris terpilih, skeleton loading, empty & error state, serta footer paginasi.
 *
 * Komponen ini belum dipakai halaman mana pun — disiapkan sebagai fondasi
 * grid bersama (Data Browser, Table Editor, hasil query) agar tidak ada tiga
 * implementasi tabel yang berbeda.
 */
export function DataGrid<TRow>({
  columns,
  rows,
  getRowId,
  sort = null,
  onSortChange,
  loading = false,
  error = '',
  emptyTitle = 'Belum ada data',
  emptyDescription,
  density = 'comfortable',
  selectedIds,
  onSelectionChange,
  onRowClick,
  pagination,
  renderRowActions,
  className = '',
}: DataGridProps<TRow>) {
  const [internalSort, setInternalSort] = useState<DataGridSortState | null>(
    sort,
  )
  // Mode tak-terkendali: DataGrid mengurutkan barisnya sendiri.
  const uncontrolled = onSortChange === undefined
  const activeSort = uncontrolled ? internalSort : sort
  const orderedRows = uncontrolled
    ? sortGridRows(rows, internalSort, columns)
    : rows

  const visibleColumns = columns.filter((column) => column.hidden !== true)
  const selectable = Boolean(selectedIds && onSelectionChange)
  const cellPadding = DENSITY_CLASSES[density]
  const selectedSet = new Set(selectedIds ?? [])

  const resolveRowId = (row: TRow, index: number): string =>
    getRowId ? getRowId(row, index) : String(index)

  const allVisibleSelected =
    selectable &&
    orderedRows.length > 0 &&
    orderedRows.every((row, index) => selectedSet.has(resolveRowId(row, index)))

  const toggleAll = () => {
    if (!onSelectionChange) return
    if (allVisibleSelected) {
      onSelectionChange([])
      return
    }
    onSelectionChange(orderedRows.map((row, index) => resolveRowId(row, index)))
  }

  const toggleRow = (id: string) => {
    if (!onSelectionChange) return
    const next = new Set(selectedSet)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onSelectionChange(Array.from(next))
  }

  const handleSort = (column: DataGridColumn<TRow>) => {
    const sortable = column.sortable ?? Boolean(column.accessor)
    if (!sortable || !column.accessor) return

    if (uncontrolled) {
      setInternalSort((current) => nextSortState(current, column.id))
      return
    }
    const next = nextSortState(activeSort ?? null, column.id)
    onSortChange?.(next)
  }

  return (
    <div
      className={`overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212] ${className}`}
    >
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900/60">
              {selectable && (
                <th scope="col" className={`${cellPadding} w-10`}>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAll}
                    aria-label="Pilih semua baris di halaman ini"
                    className="h-3.5 w-3.5 rounded border-neutral-300 accent-neutral-900 dark:accent-white"
                  />
                </th>
              )}
              {visibleColumns.map((column) => {
                const sortable = column.sortable ?? Boolean(column.accessor)
                const isActive = activeSort?.columnId === column.id
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={
                      isActive
                        ? activeSort?.direction === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                    style={column.width ? { width: column.width } : undefined}
                    className={`${cellPadding} ${ALIGN_CLASSES[column.align ?? 'left']} text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(column)}
                        className="inline-flex items-center gap-1 transition hover:text-neutral-900 dark:hover:text-neutral-100"
                      >
                        <span>{column.header}</span>
                        <SortIndicator
                          active={isActive}
                          direction={
                            isActive ? (activeSort?.direction ?? null) : null
                          }
                        />
                      </button>
                    ) : (
                      <span>{column.header}</span>
                    )}
                    {column.caption && (
                      <span className="mt-0.5 block text-[10px] font-normal normal-case tracking-normal text-neutral-400">
                        {column.caption}
                      </span>
                    )}
                  </th>
                )
              })}
              {renderRowActions && (
                <th
                  scope="col"
                  className={`${cellPadding} text-right text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400`}
                >
                  Aksi
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {loading &&
              Array.from({ length: 5 }).map((_, rowIndex) => (
                <tr
                  key={`skeleton-${rowIndex}`}
                  className="border-b border-neutral-100 dark:border-neutral-900"
                >
                  {selectable && (
                    <td className={cellPadding}>
                      <span className="block h-3 w-3 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                    </td>
                  )}
                  {visibleColumns.map((column) => (
                    <td key={column.id} className={cellPadding}>
                      <span className="block h-3 w-full max-w-[180px] animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                    </td>
                  ))}
                  {renderRowActions && (
                    <td className={cellPadding}>
                      <span className="ml-auto block h-3 w-3 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                    </td>
                  )}
                </tr>
              ))}

            {!loading &&
              orderedRows.map((row, index) => {
                const rowId = resolveRowId(row, index)
                const isSelected = selectedSet.has(rowId)
                return (
                  <tr
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`border-b border-neutral-100 transition last:border-0 dark:border-neutral-900 ${
                      isSelected
                        ? 'bg-neutral-100 dark:bg-neutral-900'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                    } ${onRowClick ? 'cursor-pointer' : ''}`}
                  >
                    {selectable && (
                      <td className={cellPadding}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(event) => {
                            event.stopPropagation()
                            toggleRow(rowId)
                          }}
                          aria-label={`Pilih baris ${rowId}`}
                          className="h-3.5 w-3.5 rounded border-neutral-300 accent-neutral-900 dark:accent-white"
                        />
                      </td>
                    )}
                    {visibleColumns.map((column) => (
                      <td
                        key={column.id}
                        className={`${cellPadding} ${ALIGN_CLASSES[column.align ?? 'left']} text-neutral-700 dark:text-neutral-300`}
                      >
                        {column.render
                          ? column.render(row)
                          : formatGridCell(column.accessor?.(row))}
                      </td>
                    ))}
                    {renderRowActions && (
                      <td className={`${cellPadding} text-right`}>
                        <div className="inline-flex items-center gap-1">
                          {renderRowActions(row)}
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>

      {error !== '' && (
        <div className="flex items-start gap-2 border-t border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && error === '' && orderedRows.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
          <span className="rounded-full bg-neutral-100 p-2.5 text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
            <Inbox className="h-5 w-5" />
          </span>
          <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
            {emptyTitle}
          </p>
          {emptyDescription && (
            <p className="max-w-md text-xs text-neutral-500 dark:text-neutral-400">
              {emptyDescription}
            </p>
          )}
        </div>
      )}

      {pagination && orderedRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 px-3 py-2 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          <span>
            {describeGridPage({
              rows: orderedRows,
              page: pagination.page,
              pageSize: pagination.pageSize,
              pageCount: pagination.pageCount,
              total: pagination.total,
              unfilteredTotal: pagination.unfilteredTotal ?? pagination.total,
            })}
          </span>
          <div className="flex items-center gap-2">
            {pagination.onPageSizeChange && pagination.pageSizeOptions && (
              <select
                value={pagination.pageSize}
                onChange={(event) =>
                  pagination.onPageSizeChange?.(Number(event.target.value))
                }
                aria-label="Jumlah baris per halaman"
                className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs dark:border-neutral-800 dark:bg-[#121212]"
              >
                {pagination.pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size} baris
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              disabled={pagination.page <= 1}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 font-medium transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:hover:bg-neutral-800"
            >
              <ChevronLeft className="h-3 w-3" />
              Sebelumnya
            </button>
            <span className="tabular-nums">
              {pagination.page} / {pagination.pageCount}
            </span>
            <button
              type="button"
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              disabled={pagination.page >= pagination.pageCount}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 font-medium transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:hover:bg-neutral-800"
            >
              Berikutnya
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
