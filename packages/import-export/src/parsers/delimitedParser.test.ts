import { describe, expect, it } from 'vitest'
import { parseDelimited, parseDelimitedRows } from './delimitedParser.js'

describe('parseDelimited (CSV)', () => {
  it('membaca header + baris data dasar', () => {
    const result = parseDelimited('id,name\n1,Ani\n2,Budi\n')
    expect(result.headers).toEqual(['id', 'name'])
    expect(result.rows).toEqual([
      { id: '1', name: 'Ani' },
      { id: '2', name: 'Budi' },
    ])
    expect(result.mismatchedRows).toBe(0)
  })

  it('menghormati newline di dalam sel berkutip (bug parser lama)', () => {
    const csv = 'id,catatan\n1,"baris satu\nbaris dua"\n2,"dengan, koma"\n'
    const result = parseDelimited(csv)
    expect(result.rows).toEqual([
      { id: '1', catatan: 'baris satu\nbaris dua' },
      { id: '2', catatan: 'dengan, koma' },
    ])
    expect(result.mismatchedRows).toBe(0)
  })

  it('menangani kutip ganda ter-escape dan BOM Excel', () => {
    const csv = '\uFEFFid,judul\n1,"kata ""kutip"" di dalam"\n'
    const result = parseDelimited(csv)
    expect(result.headers).toEqual(['id', 'judul'])
    expect(result.rows[0]?.judul).toBe('kata "kutip" di dalam')
  })

  it('mendukung CRLF (ekspor Windows) tanpa menyisakan \\r', () => {
    const result = parseDelimited('id,name\r\n1,Ani\r\n2,Budi\r\n')
    expect(result.rows).toEqual([
      { id: '1', name: 'Ani' },
      { id: '2', name: 'Budi' },
    ])
  })

  it('membaca TSV dengan delimiter tab', () => {
    const result = parseDelimited('id\tname\n1\tAni\n', { delimiter: '\t' })
    expect(result.rows).toEqual([{ id: '1', name: 'Ani' }])
  })

  it('melewati baris kosong dan baris komentar', () => {
    const result = parseDelimited('# komentar\nid,name\n\n1,Ani\n')
    expect(result.headers).toEqual(['id', 'name'])
    expect(result.rows).toHaveLength(1)
  })

  it('menandai baris dengan jumlah sel tidak cocok', () => {
    const result = parseDelimited('id,name\n1\n2,Budi,ekstra\n')
    expect(result.mismatchedRows).toBe(2)
    expect(result.rows[0]).toEqual({ id: '1', name: '' })
  })

  it('memberi nama kolom pengganti untuk header kosong', () => {
    const result = parseDelimited('id,,name\n1,x,Ani\n')
    expect(result.headers).toEqual(['id', 'column_2', 'name'])
  })

  it('mendukung mode tanpa header', () => {
    const result = parseDelimited('1,Ani\n2,Budi\n', { hasHeader: false })
    expect(result.headers).toEqual(['column_1', 'column_2'])
    expect(result.rows).toEqual([
      { column_1: '1', column_2: 'Ani' },
      { column_1: '2', column_2: 'Budi' },
    ])
  })

  it('mengembalikan hasil kosong untuk teks kosong', () => {
    expect(parseDelimited('')).toEqual({
      headers: [],
      rows: [],
      mismatchedRows: 0,
    })
    expect(parseDelimitedRows('   ')).toEqual([])
  })

  it('menolak delimiter yang lebih dari satu karakter', () => {
    expect(() => parseDelimited('a,b', { delimiter: '||' })).toThrow(
      /satu karakter/u,
    )
  })
})
