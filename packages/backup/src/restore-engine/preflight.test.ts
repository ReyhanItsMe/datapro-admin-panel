import { describe, expect, it } from 'vitest'
import { sha256Hex } from '../backup-engine/checksum.js'
import { runRestorePreflight } from './preflight.js'

describe('runRestorePreflight', () => {
  it('menolak restore ketika koneksi belum terhubung', () => {
    const result = runRestorePreflight({ connectionName: 'Demo SQLite', connected: false })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('NOT_CONNECTED')
      expect(result.reason).toContain('Demo SQLite')
    }
  })

  it('menolak restore ketika checksum tidak cocok', () => {
    const result = runRestorePreflight({
      connectionName: 'Demo',
      connected: true,
      content: 'isi baru',
      expectedChecksum: sha256Hex('isi lama'),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('CHECKSUM_MISMATCH')
  })

  it('meloloskan restore dengan checksum yang cocok', () => {
    const content = 'INSERT INTO users VALUES (1);'
    const result = runRestorePreflight({
      connectionName: 'Demo',
      connected: true,
      content,
      expectedChecksum: sha256Hex(content),
    })
    expect(result).toEqual({ ok: true, checksumVerified: true })
  })

  it('melewati cek checksum bila isi file tidak disertakan', () => {
    const result = runRestorePreflight({ connectionName: 'Demo', connected: true })
    expect(result).toEqual({ ok: true, checksumVerified: false })
  })
})
