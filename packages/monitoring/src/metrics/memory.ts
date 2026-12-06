/** Konversi & persentase memori (bytes → MB, used/total → persen). */

export const BYTES_PER_MB = 1024 * 1024

export function toMegabytes(bytes: number): number {
  if (!Number.isFinite(bytes) || bytes < 0) return 0
  return Math.round((bytes / BYTES_PER_MB) * 10) / 10
}

export function memoryPercent(usedBytes: number, totalBytes: number): number {
  if (!Number.isFinite(usedBytes) || !Number.isFinite(totalBytes) || totalBytes <= 0) {
    return 0
  }
  const percent = (usedBytes / totalBytes) * 100
  return Math.round(Math.min(100, Math.max(0, percent)) * 10) / 10
}

/** Ambang peringatan UI: `normal` < 70%, `warn` < 90%, sisanya `critical`. */
export function memoryPressure(percent: number): 'normal' | 'warn' | 'critical' {
  if (!Number.isFinite(percent)) return 'normal'
  if (percent >= 90) return 'critical'
  if (percent >= 70) return 'warn'
  return 'normal'
}
