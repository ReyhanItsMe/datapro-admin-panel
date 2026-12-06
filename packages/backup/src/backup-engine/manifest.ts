/**
 * Manifest backup: file JSON yang mencatat semua snapshot beserta checksum-nya.
 * Semua fungsi di sini murni (tanpa filesystem) supaya mudah diuji; pembacaan
 * & penulisan file tetap dilakukan service.
 */

export interface BackupManifestEntry {
  id: string
  fileName: string
  sizeBytes: number
  checksumSha256: string
  createdAt: string
  verified?: boolean
}

export interface BackupManifestSummary {
  count: number
  totalBytes: number
  oldestCreatedAt: string | null
  newestCreatedAt: string | null
  unverifiedCount: number
}

function isEntry(value: unknown): value is BackupManifestEntry {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    typeof record.fileName === 'string' &&
    typeof record.checksumSha256 === 'string'
  )
}

/**
 * Parse manifest dengan toleransi: isi rusak/bukan array menghasilkan daftar
 * kosong (perilaku lama), tetapi entri yang tidak punya field wajib dibuang
 * agar tidak membuat backup setengah valid.
 */
export function parseManifest<T extends BackupManifestEntry = BackupManifestEntry>(
  raw: string,
): T[] {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isEntry) as T[]
  } catch {
    return []
  }
}

/** Serialisasi manifest: JSON rapi + newline akhir (mudah di-diff). */
export function serializeManifest(entries: readonly BackupManifestEntry[]): string {
  return `${JSON.stringify(entries, null, 2)}\n`
}

/** Tambah entri baru di awal (terbaru dulu) atau ganti entri dengan id sama. */
export function upsertManifestEntry<T extends BackupManifestEntry>(
  entries: readonly T[],
  entry: T,
): T[] {
  const without = entries.filter((item) => item.id !== entry.id)
  return [entry, ...without]
}

export function removeManifestEntry<T extends BackupManifestEntry>(
  entries: readonly T[],
  id: string,
): T[] {
  return entries.filter((item) => item.id !== id)
}

export function findManifestEntry<T extends BackupManifestEntry>(
  entries: readonly T[],
  id: string,
): T | null {
  return entries.find((item) => item.id === id) ?? null
}

export function summarizeManifest(
  entries: readonly BackupManifestEntry[],
): BackupManifestSummary {
  if (entries.length === 0) {
    return {
      count: 0,
      totalBytes: 0,
      oldestCreatedAt: null,
      newestCreatedAt: null,
      unverifiedCount: 0,
    }
  }

  let totalBytes = 0
  let oldest = Number.POSITIVE_INFINITY
  let newest = Number.NEGATIVE_INFINITY
  let unverifiedCount = 0

  for (const entry of entries) {
    totalBytes += Number.isFinite(entry.sizeBytes) ? entry.sizeBytes : 0
    const time = Date.parse(entry.createdAt)
    if (Number.isFinite(time)) {
      oldest = Math.min(oldest, time)
      newest = Math.max(newest, time)
    }
    if (!entry.verified) unverifiedCount += 1
  }

  return {
    count: entries.length,
    totalBytes,
    oldestCreatedAt: Number.isFinite(oldest)
      ? new Date(oldest).toISOString()
      : null,
    newestCreatedAt: Number.isFinite(newest)
      ? new Date(newest).toISOString()
      : null,
    unverifiedCount,
  }
}
