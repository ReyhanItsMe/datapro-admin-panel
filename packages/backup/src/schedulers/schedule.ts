/** Jeda antar-jadwal backup dalam milidetik. */
export type BackupScheduleInterval = 'hourly' | 'every6h' | 'daily' | 'weekly'

export const INTERVAL_MS: Record<BackupScheduleInterval, number> = {
  hourly: 60 * 60 * 1000,
  every6h: 6 * 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
}

export const INTERVAL_LABELS: Record<BackupScheduleInterval, string> = {
  hourly: 'Setiap jam',
  every6h: 'Setiap 6 jam',
  daily: 'Harian',
  weekly: 'Mingguan',
}

export interface ScheduleLike {
  enabled: boolean
  nextRunAt: string
}

export function computeNextRun(
  interval: BackupScheduleInterval,
  from: number | Date = Date.now(),
): string {
  const base = from instanceof Date ? from.getTime() : from
  return new Date(base + INTERVAL_MS[interval]).toISOString()
}

/** Jadwal dianggap jatuh tempo bila aktif dan `nextRunAt` sudah lewat. */
export function isScheduleDue(schedule: ScheduleLike, now = Date.now()): boolean {
  if (!schedule.enabled) return false
  const dueAt = Date.parse(schedule.nextRunAt)
  if (!Number.isFinite(dueAt)) return false
  return dueAt <= now
}

/** `nextRunAt` pengganti saat koneksi belum terhubung (coba lagi nanti). */
export function retryDelayMs(): number {
  return 5 * 60 * 1000
}

export function describeInterval(interval: BackupScheduleInterval): string {
  return INTERVAL_LABELS[interval] ?? interval
}
