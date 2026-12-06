/** Helper format angka/tanggal yang dipakai bersama oleh server & web. */

/** Label byte ringkas: `512 B`, `1.5 KB`, `2.00 MB`, `1.20 GB`. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

/**
 * Uptime ringkas dengan satuan Indonesia:
 * `45d` (45 detik), `3m 20d`, `4j 36m`.
 */
export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours}j ${minutes}m`
  if (minutes > 0) return `${minutes}m ${secs}d`
  return `${secs}d`
}

/** Persentase satu desimal, dijepit 0–100. */
export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—'
  const clamped = Math.min(100, Math.max(0, value))
  return `${clamped.toFixed(digits)}%`
}

/** Angka ringkas: `1.2 rb`, `3.4 jt` (gaya Indonesia). */
export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs < 1000) return String(value)
  if (abs < 1_000_000) return `${(value / 1000).toFixed(1)} rb`
  if (abs < 1_000_000_000) return `${(value / 1_000_000).toFixed(1)} jt`
  return `${(value / 1_000_000_000).toFixed(1)} miliar`
}

/** Tanggal + jam lokal Indonesia; input tidak valid dikembalikan apa adanya. */
export function formatDateTimeId(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) return isoTimestamp
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}
