import { useCallback, useMemo, useState } from 'react'
import {
  DATA_GRID_PAGE_SIZES,
  filterGridRows,
  nextSortState,
  paginateGridRows,
  sortGridRows,
  type DataGridPage,
} from './dataGridModel'
import type {
  DataGridColumn,
  DataGridSortState,
} from './dataGridTypes'

export interface UseDataGridOptions<TRow> {
  rows: readonly TRow[]
  columns: readonly DataGridColumn<TRow>[]
  initialPageSize?: number
  /** Sorting awal (mis. PK ascending). */
  initialSort?: DataGridSortState | null
}

export interface UseDataGridResult<TRow> extends DataGridPage<TRow> {
  sort: DataGridSortState | null
  onSortChange: (sort: DataGridSortState | null) => void
  search: string
  onSearchChange: (value: string) => void
  toggleSort: (columnId: string) => void
  pageSize: number
  onPageSizeChange: (size: number) => void
  setPage: (page: number) => void
  pageSizeOptions: readonly number[]
  /** Baris hasil filter + sort (belum dipotong per halaman). */
  processedRows: TRow[]
}

/**
 * State siap pakai untuk `DataGrid`: sorting, pencarian teks, dan paginasi
 * sisi klien. Untuk dataset besar (server-side paging) tetap pakai state
 * milik pemanggil dan cukup render `<DataGrid />` secara terkendali.
 */
export function useDataGrid<TRow>({
  rows,
  columns,
  initialPageSize = DATA_GRID_PAGE_SIZES[1],
  initialSort = null,
}: UseDataGridOptions<TRow>): UseDataGridResult<TRow> {
  const [sort, setSort] = useState<DataGridSortState | null>(initialSort)
  const [search, setSearch] = useState('')
  const [page, setPageState] = useState(1)
  const [pageSize, setPageSizeState] = useState(initialPageSize)

  const processedRows = useMemo(() => {
    const filtered = filterGridRows(rows, columns, search)
    return sortGridRows(filtered, sort, columns)
  }, [rows, columns, search, sort])

  const pageResult = useMemo(
    () => paginateGridRows(processedRows, page, pageSize, rows.length),
    [processedRows, page, pageSize, rows.length],
  )

  const onSortChange = useCallback((next: DataGridSortState | null) => {
    setSort(next)
    setPageState(1)
  }, [])

  const onSearchChange = useCallback((value: string) => {
    setSearch(value)
    setPageState(1)
  }, [])

  const toggleSort = useCallback(
    (columnId: string) => {
      setSort((current) => nextSortState(current, columnId))
      setPageState(1)
    },
    [],
  )

  const onPageSizeChange = useCallback((size: number) => {
    setPageSizeState(size)
    setPageState(1)
  }, [])

  return {
    ...pageResult,
    sort,
    onSortChange,
    search,
    onSearchChange,
    toggleSort,
    pageSize: pageResult.pageSize,
    onPageSizeChange,
    setPage: setPageState,
    pageSizeOptions: DATA_GRID_PAGE_SIZES,
    processedRows,
  }
}
