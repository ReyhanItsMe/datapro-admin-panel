/**
 * Registri eksekusi kueri: batas waktu, pembatalan, dan pemantauan kueri aktif.
 *
 * Sebelum modul ini ada, seluruh logika tersebut menumpang di
 * `apps/server/src/services/queryCancellationService.ts` (114 LOC) sehingga:
 * - batas waktu & pembatalan hanya bisa diuji lewat route Fastify,
 * - pesan galat ditulis ulang di dua tempat (route query & controller saved query),
 * - angka 1.000/300.000 ms tersebar sebagai literal.
 *
 * Yang tetap di server hanya bagian yang butuh koneksi database: `KILL QUERY`
 * (MySQL/MariaDB) dan `pg_cancel_backend()` (PostgreSQL).
 */

/** Batas bawah & atas waktu eksekusi kueri (ms), dipakai juga oleh skema zod. */
export const QUERY_TIMEOUT_MIN_MS = 1_000
export const QUERY_TIMEOUT_MAX_MS = 300_000
/** Batas waktu bawaan bila permintaan tidak menyebutkannya. */
export const QUERY_TIMEOUT_DEFAULT_MS = 30_000

/** Kueri melewati batas waktu yang ditentukan. */
export class QueryTimeoutError extends Error {
  readonly code = 'QUERY_TIMEOUT'
  readonly queryId: string
  readonly timeoutMs: number
  /** Lama eksekusi sebenarnya, bila diketahui (kasus driver sinkron). */
  readonly elapsedMs?: number

  constructor(queryId: string, timeoutMs: number, elapsedMs?: number) {
    super(
      `Eksekusi query melewati batas waktu (${Math.round(timeoutMs / 1000)} detik).`,
    )
    this.name = 'QueryTimeoutError'
    this.queryId = queryId
    this.timeoutMs = timeoutMs
    if (elapsedMs !== undefined) this.elapsedMs = elapsedMs
  }
}

/** Kueri dihentikan atas permintaan pengguna atau saat server dimatikan. */
export class QueryCancelledError extends Error {
  readonly code = 'QUERY_CANCELLED'
  readonly queryId: string

  constructor(
    queryId: string,
    message = 'Eksekusi query dibatalkan oleh pengguna.',
  ) {
    super(message)
    this.name = 'QueryCancelledError'
    this.queryId = queryId
  }
}

export interface ActiveQuery {
  queryId: string
  connectionId: string
  startedAt: number
  timeoutMs: number
}

export interface RunQueryParams<T> {
  queryId: string
  connectionId: string
  /** Kosong → `defaultTimeoutMs`. Di luar rentang → dijepit ke batas terdekat. */
  timeoutMs?: number | null
  runner: () => Promise<T>
}

export type CancelReason =
  | 'dibatalkan'
  | 'tidak-ditemukan'
  | 'koneksi-lain'

export interface CancelOutcome {
  cancelled: boolean
  reason: CancelReason
}

export interface QueryEngineOptions {
  now?: () => number
  /**
   * Periksa tenggat **setelah** runner selesai. Diperlukan untuk driver
   * sinkron (mis. `sql.js`) yang memblokir event loop sehingga timer
   * batas waktu tidak pernah sempat berjalan.
   */
  enforceDeadline?: boolean
  defaultTimeoutMs?: number
  minTimeoutMs?: number
  maxTimeoutMs?: number
}

interface ActiveEntry extends ActiveQuery {
  cancelled: boolean
  reject?: (error: Error) => void
}

export class QueryEngine {
  private readonly activeQueries = new Map<string, ActiveEntry>()
  private readonly now: () => number
  private readonly defaultTimeoutMs: number
  private readonly minTimeoutMs: number
  private readonly maxTimeoutMs: number
  private readonly enforceDeadline: boolean

  constructor(options: QueryEngineOptions = {}) {
    this.now = options.now ?? (() => Date.now())
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? QUERY_TIMEOUT_DEFAULT_MS
    this.minTimeoutMs = options.minTimeoutMs ?? QUERY_TIMEOUT_MIN_MS
    this.maxTimeoutMs = options.maxTimeoutMs ?? QUERY_TIMEOUT_MAX_MS
    this.enforceDeadline = options.enforceDeadline ?? true
  }

  /** Jepit nilai dari klien ke rentang yang diizinkan. */
  resolveTimeout(timeoutMs?: number | null): number {
    if (timeoutMs === undefined || timeoutMs === null || Number.isNaN(timeoutMs)) {
      return this.defaultTimeoutMs
    }
    if (timeoutMs <= 0) return this.defaultTimeoutMs
    return Math.min(this.maxTimeoutMs, Math.max(this.minTimeoutMs, Math.trunc(timeoutMs)))
  }

  /**
   * Jalankan `runner` sambil mendaftarkannya sebagai kueri aktif, sehingga bisa
   * dibatalkan lewat `cancel()` atau dihentikan oleh batas waktu.
   *
   * Nilai kembalian `runner` diteruskan apa adanya; galat asli juga tidak
   * dibungkus agar kode pemanggil tidak perlu mengubah penanganan galat.
   */
  async run<T>(params: RunQueryParams<T>): Promise<T> {
    const timeoutMs = this.resolveTimeout(params.timeoutMs)
    const entry: ActiveEntry = {
      queryId: params.queryId,
      connectionId: params.connectionId,
      startedAt: this.now(),
      timeoutMs,
      cancelled: false,
    }
    // `queryId` yang sama menimpa entri lama: klien yang mengulang permintaan
    // dengan id yang sama tidak boleh dianggap galat.
    this.activeQueries.set(params.queryId, entry)

    let timer: ReturnType<typeof setTimeout> | undefined

    try {
      const guard = new Promise<never>((_resolve, reject) => {
        entry.reject = reject
        timer = setTimeout(() => {
          entry.cancelled = true
          reject(new QueryTimeoutError(params.queryId, timeoutMs))
        }, timeoutMs)
        ;(timer as unknown as { unref?: () => void }).unref?.()
      })

      const value = await Promise.race([params.runner(), guard])

      // Driver sinkron (sql.js) menahan event loop, jadi timer di atas
      // tidak pernah berjalan. Tanpa pemeriksaan ini, kueri 13 detik dengan
      // batas 1 detik tetap dianggap sukses.
      const elapsedMs = this.now() - entry.startedAt
      if (this.enforceDeadline && elapsedMs > timeoutMs) {
        throw new QueryTimeoutError(params.queryId, timeoutMs, elapsedMs)
      }

      return value
    } finally {
      if (timer) clearTimeout(timer)
      this.activeQueries.delete(params.queryId)
    }
  }

  /**
   * Batalkan kueri aktif. `connectionId` opsional dipakai untuk memastikan
   * kueri milik koneksi lain tidak bisa dibatalkan.
   */
  cancel(
    queryId: string,
    connectionId?: string,
    message = 'Eksekusi query dibatalkan oleh pengguna.',
  ): CancelOutcome {
    const entry = this.activeQueries.get(queryId)
    if (!entry) return { cancelled: false, reason: 'tidak-ditemukan' }
    if (connectionId && entry.connectionId !== connectionId) {
      return { cancelled: false, reason: 'koneksi-lain' }
    }

    entry.cancelled = true
    entry.reject?.(new QueryCancelledError(queryId, message))
    this.activeQueries.delete(queryId)
    return { cancelled: true, reason: 'dibatalkan' }
  }

  /** Hentikan semua kueri aktif (dipakai saat server dimatikan). */
  clear(message = 'Server dihentikan, eksekusi query dibatalkan.'): number {
    const ids = [...this.activeQueries.keys()]
    for (const id of ids) this.cancel(id, undefined, message)
    return ids.length
  }

  active(connectionId?: string): ActiveQuery[] {
    const entries = [...this.activeQueries.values()]
    return entries
      .filter((entry) => !connectionId || entry.connectionId === connectionId)
      .map(({ queryId, connectionId: connId, startedAt, timeoutMs }) => ({
        queryId,
        connectionId: connId,
        startedAt,
        timeoutMs,
      }))
  }

  activeCount(connectionId?: string): number {
    return this.active(connectionId).length
  }
}
