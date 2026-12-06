import { describe, expect, it } from 'vitest'
import { sha256Hex, verifyChecksum } from './checksum.js'
import {
  findManifestEntry,
  parseManifest,
  removeManifestEntry,
  serializeManifest,
  summarizeManifest,
  upsertManifestEntry,
  type BackupManifestEntry,
} from './manifest.js'

const entry = (id: string, extra: Partial<BackupManifestEntry> = {}): BackupManifestEntry => ({
  id,
  fileName: `${id}.sql`,
  sizeBytes: 1024,
  checksumSha256: 'abc123',
  createdAt: '2026-12-04T10:00:00.000Z',
  verified: true,
  ...extra,
})

describe('checksum', () => {
  it('menghasilkan SHA-256 heksadesimal yang stabil', () => {
    const hash = sha256Hex('datapro')
    expect(hash).toHaveLength(64)
    expect(hash).toBe(sha256Hex(Buffer.from('datapro')))
    expect(hash).toBe(sha256Hex('datapro'))
  })

  it('memverifikasi isi file terhadap checksum manifest', () => {
    const content = 'INSERT INTO users VALUES (1);'
    const ok = verifyChecksum(content, sha256Hex(content))
    expect(ok.ok).toBe(true)
    expect(ok.actual).toBe(ok.expected)

    const tampered = verifyChecksum('isi berubah', sha256Hex(content))
    expect(tampered.ok).toBe(false)
    expect(tampered.actual).not.toBe(tampered.expected)
  })

  it('menolak checksum dengan panjang berbeda tanpa melempar error', () => {
    expect(verifyChecksum('x', 'pendek').ok).toBe(false)
  })
})

describe('manifest', () => {
  it('mem-parse manifest valid dan membuang entri cacat', () => {
    const raw = JSON.stringify([entry('b1'), { id: 'rusak' }, null, 42])
    const parsed = parseManifest(raw)
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.id).toBe('b1')
  })

  it('mengembalikan daftar kosong untuk JSON rusak atau bukan array', () => {
    expect(parseManifest('{bukan json')).toEqual([])
    expect(parseManifest('{"a":1}')).toEqual([])
    expect(parseManifest('[]')).toEqual([])
  })

  it('serialisasi menghasilkan JSON rapi berakhiran newline', () => {
    const text = serializeManifest([entry('b1')])
    expect(text.endsWith('\n')).toBe(true)
    expect(JSON.parse(text)).toHaveLength(1)
  })

  it('upsert menaruh entri terbaru di depan dan mengganti id yang sama', () => {
    const initial = [entry('b1')]
    const added = upsertManifestEntry(initial, entry('b2'))
    expect(added.map((item) => item.id)).toEqual(['b2', 'b1'])

    const replaced = upsertManifestEntry(added, entry('b1', { sizeBytes: 2048 }))
    expect(replaced).toHaveLength(2)
    expect(replaced.find((item) => item.id === 'b1')?.sizeBytes).toBe(2048)
  })

  it('remove & find bekerja berdasarkan id', () => {
    const entries = [entry('b1'), entry('b2')]
    expect(removeManifestEntry(entries, 'b1').map((item) => item.id)).toEqual(['b2'])
    expect(findManifestEntry(entries, 'b2')?.id).toBe('b2')
    expect(findManifestEntry(entries, 'b3')).toBeNull()
  })

  it('meringkas jumlah, ukuran total, dan snapshot belum terverifikasi', () => {
    const summary = summarizeManifest([
      entry('b1', { sizeBytes: 100, createdAt: '2026-12-01T00:00:00.000Z' }),
      entry('b2', { sizeBytes: 200, createdAt: '2026-12-03T00:00:00.000Z', verified: false }),
    ])
    expect(summary.count).toBe(2)
    expect(summary.totalBytes).toBe(300)
    expect(summary.oldestCreatedAt).toBe('2026-12-01T00:00:00.000Z')
    expect(summary.newestCreatedAt).toBe('2026-12-03T00:00:00.000Z')
    expect(summary.unverifiedCount).toBe(1)
  })

  it('memberi ringkasan nol untuk manifest kosong', () => {
    expect(summarizeManifest([])).toEqual({
      count: 0,
      totalBytes: 0,
      oldestCreatedAt: null,
      newestCreatedAt: null,
      unverifiedCount: 0,
    })
  })
})
