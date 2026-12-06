import { describe, expect, it } from 'vitest'
import {
  escapeDelimitedValue,
  resolveColumns,
  serializeDelimited,
} from './delimitedSerializer.js'

describe('delimitedSerializer', () => {
  it('meng-escape delimiter, kutip ganda, dan line break sesuai RFC 4180', () => {
    expect(escapeDelimitedValue('Reyhan, Pratama')).toBe('"Reyhan, Pratama"')
    expect(escapeDelimitedValue('kata "kutip"')).toBe('"kata ""kutip"""')
    expect(escapeDelimitedValue('baris1\nbaris2')).toBe('"baris1\nbaris2"')
    expect(escapeDelimitedValue('aman')).toBe('aman')
  })

  it('meng-escape tab saat menulis TSV', () => {
    expect(escapeDelimitedValue('a\tb', '\t')).toBe('"a\tb"')
  })

  it('menulis header + baris data untuk CSV', () => {
    const text = serializeDelimited(
      [
        { id: 1, nama: 'Reyhan, S.Kom', kota: 'Bandung' },
        { id: 2, nama: 'Siti "S"', kota: null },
      ],
      ['id', 'nama', 'kota'],
    )
    expect(text).toBe(
      'id,nama,kota\n1,"Reyhan, S.Kom",Bandung\n2,"Siti ""S""",\n',
    )
  })

  it('mendukung TSV, newline kustom, dan tanpa header', () => {
    const text = serializeDelimited([{ a: 'x', b: 'y' }], ['a', 'b'], {
      delimiter: '\t',
      newline: '\r\n',
      includeHeader: false,
    })
    expect(text).toBe('x\ty\r\n')
  })

  it('mengganti nilai kosong dengan nullValue bila diminta', () => {
    const text = serializeDelimited([{ a: null }], ['a'], {
      nullValue: 'NULL',
      includeHeader: false,
    })
    expect(text).toBe('NULL\n')
  })

  it('mengembalikan string kosong untuk data dan kolom kosong', () => {
    expect(serializeDelimited([], [])).toBe('')
    expect(serializeDelimited([], [], { includeHeader: false })).toBe('')
  })

  it('menyerialkan objek dan Buffer dengan representasi aman', () => {
    const text = serializeDelimited(
      [{ meta: { a: 1 }, blob: Buffer.from('hi') }],
      ['meta', 'blob'],
      { includeHeader: false },
    )
    expect(text).toContain('{""a"":1}')
    expect(text).toContain(Buffer.from('hi').toString('base64'))
  })

  it('menurunkan daftar kolom dari baris pertama', () => {
    expect(resolveColumns([{ a: 1, b: 2 }])).toEqual(['a', 'b'])
    expect(resolveColumns([])).toEqual([])
  })
})
