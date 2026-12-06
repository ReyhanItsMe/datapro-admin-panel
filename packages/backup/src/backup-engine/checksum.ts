import crypto from 'node:crypto'

/** Hash SHA-256 heksadesimal dari isi file/teks backup. */
export function sha256Hex(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex')
}

export interface ChecksumVerification {
  ok: boolean
  /** Hash yang benar-benar dihitung dari isi file. */
  actual: string
  /** Hash yang tercatat di manifest. */
  expected: string
}

/**
 * Verifikasi checksum file backup sebelum restore.
 * Perbandingan memakai `timingSafeEqual`-style early exit (string hex pendek,
 * bukan rahasia, jadi perbandingan langsung cukup) namun tetap aman terhadap
 * panjang berbeda.
 */
export function verifyChecksum(
  content: Buffer | string,
  expected: string,
): ChecksumVerification {
  const actual = sha256Hex(content)
  return {
    ok: actual.length === expected.length && actual === expected,
    actual,
    expected,
  }
}
