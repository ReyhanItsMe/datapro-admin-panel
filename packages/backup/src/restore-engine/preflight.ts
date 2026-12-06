import { verifyChecksum } from '../backup-engine/checksum.js'

export interface RestorePreflightInput {
  /** Nama koneksi untuk pesan ke pengguna. */
  connectionName: string
  /** Apakah koneksi target sedang terhubung. */
  connected: boolean
  /** Isi file backup (opsional: bila tidak dikirim, cek checksum dilewati). */
  content?: Buffer | string
  /** Checksum yang tercatat di manifest. */
  expectedChecksum?: string
}

export type RestorePreflightResult =
  | { ok: true; checksumVerified: boolean }
  | { ok: false; reason: string; code: 'NOT_CONNECTED' | 'CHECKSUM_MISMATCH' }

/**
 * Pemeriksaan sebelum restore berjalan. Dipisah jadi fungsi murni supaya
 * alasan penolakan konsisten dan bisa diuji tanpa filesystem/database.
 */
export function runRestorePreflight(
  input: RestorePreflightInput,
): RestorePreflightResult {
  if (!input.connected) {
    return {
      ok: false,
      code: 'NOT_CONNECTED',
      reason: `Koneksi "${input.connectionName}" belum terhubung untuk restore.`,
    }
  }

  if (input.content !== undefined && input.expectedChecksum !== undefined) {
    const verification = verifyChecksum(input.content, input.expectedChecksum)
    if (!verification.ok) {
      return {
        ok: false,
        code: 'CHECKSUM_MISMATCH',
        reason:
          'Checksum SHA-256 file backup tidak cocok (korup/berubah). Restore dibatalkan.',
      }
    }
    return { ok: true, checksumVerified: true }
  }

  return { ok: true, checksumVerified: false }
}
