import { describe, expect, it } from 'vitest'
import { parseJson, parseJsonRows } from './jsonParser.js'

describe('parseJson', () => {
  it('membaca array of object', () => {
    const result = parseJson('[{"id":1},{"id":2}]')
    expect(result.rows).toEqual([{ id: 1 }, { id: 2 }])
    expect(result.sourceKey).toBeNull()
    expect(result.ndjson).toBe(false)
  })

  it('memilih array dari objek pembungkus sesuai nama tabel', () => {
    const raw = JSON.stringify({ users: [{ id: 1 }], orders: [{ id: 9 }] })
    expect(parseJson(raw, { tableName: 'orders' }).rows).toEqual([{ id: 9 }])
    expect(parseJson(raw, { tableName: 'orders' }).sourceKey).toBe('orders')
  })

  it('jatuh ke array pertama bila nama tabel tidak diberikan', () => {
    const raw = JSON.stringify({ meta: 'x', users: [{ id: 1 }] })
    const result = parseJson(raw)
    expect(result.sourceKey).toBe('users')
    expect(result.rows).toEqual([{ id: 1 }])
  })

  it('membaca NDJSON (satu objek per baris)', () => {
    const result = parseJson('{"id":1}\n{"id":2}\n')
    expect(result.ndjson).toBe(true)
    expect(result.rows).toEqual([{ id: 1 }, { id: 2 }])
  })

  it('memperlakukan objek tunggal sebagai satu baris', () => {
    expect(parseJson('{"id":1,"name":"Ani"}').rows).toEqual([
      { id: 1, name: 'Ani' },
    ])
  })

  it('membuang elemen non-objek dari array', () => {
    expect(parseJson('[{"id":1}, 5, "x", null]').rows).toEqual([{ id: 1 }])
  })

  it('melempar pesan jelas untuk JSON rusak', () => {
    expect(() => parseJson('{rusak')).toThrow(/JSON tidak valid/u)
  })

  it('mengembalikan kosong untuk teks kosong', () => {
    expect(parseJson('   ')).toEqual({ rows: [], sourceKey: null, ndjson: false })
    expect(parseJsonRows('[]')).toEqual([])
  })
})
