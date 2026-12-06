import { describe, expect, it } from 'vitest'
import {
  DATA_GRID_PAGE_SIZES,
  canGoToNextPage,
  canGoToPreviousPage,
  compareGridValues,
  describeGridPage,
  filterGridRows,
  formatGridCell,
  nextSortState,
  paginateGridRows,
  sortGridRows,
} from './dataGridModel'
import type { DataGridColumn } from './dataGridTypes'

interface Row {
  id: number
  name: string | null
  score: number | string
  active: boolean
  createdAt: string
}

const rows: Row[] = [
  { id: 2, name: 'Budi', score: 10, active: true, createdAt: '2026-01-02' },
  { id: 1, name: 'Ani', score: 9, active: false, createdAt: '2026-01-01' },
  { id: 3, name: null, score: '100', active: true, createdAt: '2026-01-03' },
]

const columns: DataGridColumn<Row>[] = [
  { id: 'id', header: 'ID', accessor: (row) => row.id },
  { id: 'name', header: 'Nama', accessor: (row) => row.name },
  { id: 'score', header: 'Skor', accessor: (row) => row.score },
  { id: 'internal', header: 'Internal', accessor: (row) => row.id, hidden: true },
]

describe('compareGridValues', () => {
  it('mengurutkan angka dan angka berbentuk string secara numerik', () => {
    expect(compareGridValues(2, 10)).toBeLessThan(0)
    expect(compareGridValues('100', 9)).toBeGreaterThan(0)
  })

  it('menaruh null di akhir urutan', () => {
    expect(compareGridValues(null, 'a')).toBeGreaterThan(0)
    expect(compareGridValues('a', null)).toBeLessThan(0)
    expect(compareGridValues(null, null)).toBe(0)
  })

  it('membandingkan tanggal berbentuk ISO secara kronologis', () => {
    expect(compareGridValues('2026-01-01', '2026-01-03')).toBeLessThan(0)
  })
})

describe('nextSortState', () => {
  it('bersiklus asc → desc → tanpa sorting', () => {
    const asc = nextSortState(null, 'name')
    expect(asc).toEqual({ columnId: 'name', direction: 'asc' })
    const desc = nextSortState(asc, 'name')
    expect(desc).toEqual({ columnId: 'name', direction: 'desc' })
    expect(nextSortState(desc, 'name')).toBeNull()
  })

  it('memulai dari asc ketika kolom lain diklik', () => {
    expect(nextSortState({ columnId: 'name', direction: 'desc' }, 'score')).toEqual(
      { columnId: 'score', direction: 'asc' },
    )
  })
})

describe('sortGridRows', () => {
  it('mengurutkan naik & turun memakai accessor kolom', () => {
    const asc = sortGridRows(rows, { columnId: 'id', direction: 'asc' }, columns)
    expect(asc.map((row) => row.id)).toEqual([1, 2, 3])

    const desc = sortGridRows(rows, { columnId: 'score', direction: 'desc' }, columns)
    expect(desc.map((row) => row.score)).toEqual(['100', 10, 9])
  })

  it('tidak mengubah array asli dan mengembalikan salinan saat tanpa sorting', () => {
    const asc = sortGridRows(rows, { columnId: 'id', direction: 'asc' }, columns)
    expect(asc.map((row) => row.id)).toEqual([1, 2, 3])
    expect(rows.map((row) => row.id)).toEqual([2, 1, 3])
    const none = sortGridRows(rows, null, columns)
    expect(none).not.toBe(rows)
    expect(none.map((row) => row.id)).toEqual([2, 1, 3])
  })

  it('mengabaikan kolom yang tidak punya accessor', () => {
    const result = sortGridRows(
      rows,
      { columnId: 'tidak-ada', direction: 'asc' },
      columns,
    )
    expect(result.map((row) => row.id)).toEqual([2, 1, 3])
  })
})

describe('filterGridRows', () => {
  it('mencari lintas kolom tanpa peduli huruf besar/kecil', () => {
    expect(filterGridRows(rows, columns, 'ani').map((row) => row.id)).toEqual([1])
    expect(filterGridRows(rows, columns, 'BUDI').map((row) => row.id)).toEqual([2])
  })

  it('mengembalikan semua baris saat kata kunci kosong', () => {
    expect(filterGridRows(rows, columns, '   ')).toHaveLength(3)
  })

  it('melewati nilai null dan kolom yang tidak searchable', () => {
    const restricted: DataGridColumn<Row>[] = [
      { id: 'id', header: 'ID', accessor: (row) => row.id, searchable: false },
    ]
    expect(filterGridRows(rows, restricted, '2')).toHaveLength(3)
  })
})

describe('paginateGridRows', () => {
  it('memotong baris sesuai halaman & ukuran halaman', () => {
    const page = paginateGridRows(rows, 2, 2)
    expect(page.page).toBe(2)
    expect(page.pageCount).toBe(2)
    expect(page.total).toBe(3)
    expect(page.rows).toHaveLength(1)
  })

  it('menjepit nomor halaman ke rentang yang valid', () => {
    expect(paginateGridRows(rows, 99, 2).page).toBe(2)
    expect(paginateGridRows(rows, 0, 2).page).toBe(1)
    expect(paginateGridRows(rows, -5, 0).pageSize).toBe(DATA_GRID_PAGE_SIZES[0])
  })

  it('tetap mengembalikan satu halaman saat data kosong', () => {
    const page = paginateGridRows([], 1, 25)
    expect(page.pageCount).toBe(1)
    expect(page.rows).toEqual([])
  })
})

describe('formatGridCell', () => {
  it('merender null, boolean, dan objek dengan representasi yang jelas', () => {
    expect(formatGridCell(null)).toBe('—')
    expect(formatGridCell(undefined)).toBe('—')
    expect(formatGridCell(true)).toBe('true')
    expect(formatGridCell(false)).toBe('false')
    expect(formatGridCell({ a: 1 })).toBe('{"a":1}')
    expect(formatGridCell(new Date('2026-01-01T00:00:00.000Z'))).toBe(
      '2026-01-01T00:00:00.000Z',
    )
  })
})

describe('describeGridPage & navigasi', () => {
  it('menulis rentang baris yang sedang tampil', () => {
    const page = paginateGridRows(rows, 1, 2)
    expect(describeGridPage(page)).toBe('Menampilkan 1–2 dari 3 baris')
    expect(describeGridPage(paginateGridRows([], 1, 25))).toBe(
      'Tidak ada baris untuk ditampilkan',
    )
  })

  it('menyebut total sebelum filter bila ada penyaringan', () => {
    const page = paginateGridRows(rows.slice(0, 2), 1, 25, rows.length)
    expect(describeGridPage(page)).toBe('Menampilkan 1–2 dari 2 dari 3 baris')
  })

  it('menentukan tombol navigasi yang aktif', () => {
    expect(canGoToPreviousPage(1)).toBe(false)
    expect(canGoToPreviousPage(2)).toBe(true)
    expect(canGoToNextPage(1, 3)).toBe(true)
    expect(canGoToNextPage(3, 3)).toBe(false)
  })
})
