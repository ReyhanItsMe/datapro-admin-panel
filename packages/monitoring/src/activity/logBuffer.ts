/** Entri log aktivitas yang ditampilkan di panel Event & Error Logs. */
export interface ActivityLogEntry {
  id: string
  level: 'info' | 'warn' | 'error'
  source: string
  message: string
  timestamp: string
}

export interface ActivityLogBufferOptions {
  /** Jumlah maksimum entri yang disimpan. Default 100. */
  limit?: number
  /** Sumber waktu & id (di-inject untuk test). */
  now?: () => number
  randomId?: () => string
}

/**
 * Ring buffer log aktivitas: entri terbaru di depan, entri lama dibuang saat
 * melewati `limit`. Menggantikan manipulasi array + `length = 100` manual di
 * service.
 */
export class ActivityLogBuffer<TEntry extends ActivityLogEntry = ActivityLogEntry> {
  private readonly entries: TEntry[] = []
  private readonly limit: number
  private readonly now: () => number
  private readonly randomId: () => string

  constructor(options: ActivityLogBufferOptions = {}) {
    this.limit = Math.max(1, Math.floor(options.limit ?? 100))
    this.now = options.now ?? (() => Date.now())
    this.randomId =
      options.randomId ?? (() => Math.random().toString(36).slice(2, 6))
  }

  record(level: TEntry['level'], source: string, message: string): TEntry {
    const timestamp = this.now()
    const entry = {
      id: `log-${timestamp}-${this.randomId()}`,
      level,
      source,
      message,
      timestamp: new Date(timestamp).toISOString(),
    } as TEntry

    this.entries.unshift(entry)
    if (this.entries.length > this.limit) {
      this.entries.length = this.limit
    }
    return entry
  }

  list(): TEntry[] {
    return [...this.entries]
  }

  clear(): void {
    this.entries.length = 0
  }

  get size(): number {
    return this.entries.length
  }

  get capacity(): number {
    return this.limit
  }

  /** Hitung entri per level (dipakai badge ringkasan UI). */
  countByLevel(): Record<ActivityLogEntry['level'], number> {
    const counts: Record<ActivityLogEntry['level'], number> = {
      info: 0,
      warn: 0,
      error: 0,
    }
    for (const entry of this.entries) counts[entry.level] += 1
    return counts
  }
}
