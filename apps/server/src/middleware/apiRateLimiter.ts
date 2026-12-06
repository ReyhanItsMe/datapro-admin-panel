import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

export interface RateLimitDecision {
  allowed: boolean
  limit: number
  remaining: number
  /** Waktu (epoch ms) saat jendela saat ini berakhir. */
  resetAtMs: number
  retryAfterSeconds: number
}

interface WindowRecord {
  count: number
  windowStartMs: number
}

/**
 * Limiter sliding-window sederhana berbasis memori.
 * Dirancang untuk satu proses server lokal (bukan cluster) seperti
 * `LoginRateLimiter` pada `@datapro/security`, namun generik per-bucket.
 */
export class SlidingWindowLimiter {
  private readonly max: number
  private readonly windowMs: number
  private readonly records = new Map<string, WindowRecord>()
  private consumeCount = 0

  constructor(max: number, windowMs: number) {
    this.max = Math.max(1, Math.floor(max))
    this.windowMs = Math.max(1, Math.floor(windowMs))
  }

  consume(key: string, now = Date.now()): RateLimitDecision {
    this.consumeCount += 1
    if (this.consumeCount % 500 === 0) {
      this.prune(now)
    }

    const record = this.records.get(key)
    if (!record || now - record.windowStartMs >= this.windowMs) {
      this.records.set(key, { count: 1, windowStartMs: now })
      return {
        allowed: true,
        limit: this.max,
        remaining: this.max - 1,
        resetAtMs: now + this.windowMs,
        retryAfterSeconds: 0,
      }
    }

    const resetAtMs = record.windowStartMs + this.windowMs
    if (record.count >= this.max) {
      return {
        allowed: false,
        limit: this.max,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      }
    }

    record.count += 1
    return {
      allowed: true,
      limit: this.max,
      remaining: this.max - record.count,
      resetAtMs,
      retryAfterSeconds: 0,
    }
  }

  reset(key: string): void {
    this.records.delete(key)
  }

  resetAll(): void {
    this.records.clear()
  }

  prune(now = Date.now()): void {
    for (const [key, record] of this.records) {
      if (now - record.windowStartMs >= this.windowMs) {
        this.records.delete(key)
      }
    }
  }

  get size(): number {
    return this.records.size
  }
}

export interface ApiRateLimiterOptions {
  enabled?: boolean
  /** Panjang jendela dalam milidetik. Default 60 detik. */
  windowMs?: number
  /** Batas permintaan umum per IP per jendela. Default 600. */
  defaultMax?: number
  /**
   * Batas permintaan berat (eksekusi query, baca tabel, backup/restore,
   * import/export, browse filesystem). Default 120 agar penjelajahan tabel
   * yang wajar tidak terkena limit.
   */
  heavyMax?: number
  /**
   * Path yang dikecualikan. Default mengecualikan login karena sudah punya
   * limiter khusus (`LoginRateLimiter` di `routes/auth.ts`).
   */
  skipPaths?: string[]
}

const DEFAULT_SKIP_PATHS = ['/api/v1/auth/login']

/**
 * Pola endpoint berat: eksekusi query, backup/restore, import/export,
 * pembacaan filesystem, dan runtime plugin.
 */
const HEAVY_PATH_PATTERNS: readonly RegExp[] = [
  /^\/api\/v1\/connections\/[^/]+\/query\b/,
  /^\/api\/v1\/connections\/[^/]+\/tables\//,
  /^\/api\/v1\/connections\/[^/]+\/routines\b/,
  /^\/api\/v1\/backup\b/,
  /^\/api\/v1\/export\b/,
  /^\/api\/v1\/import\b/,
  /^\/api\/v1\/fs\b/,
  /^\/api\/v1\/plugins\/runtime\b/,
]

const RATE_LIMITED_MESSAGE =
  'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'

export function classifyBucketGroup(pathname: string): 'heavy' | 'default' {
  return HEAVY_PATH_PATTERNS.some((pattern) => pattern.test(pathname))
    ? 'heavy'
    : 'default'
}

function resolveClientKey(request: FastifyRequest): string {
  return request.ip || request.socket?.remoteAddress || 'unknown'
}

function sendRateLimited(
  reply: FastifyReply,
  decision: RateLimitDecision,
  bucket: string,
): FastifyReply {
  reply.header('Retry-After', String(decision.retryAfterSeconds))
  reply.header('X-RateLimit-Limit', String(decision.limit))
  reply.header('X-RateLimit-Remaining', '0')
  reply.header('X-RateLimit-Reset', String(Math.ceil(decision.resetAtMs / 1000)))
  reply.header('X-RateLimit-Bucket', bucket)
  return reply.status(429).send({
    success: false,
    code: 'RATE_LIMITED',
    message: RATE_LIMITED_MESSAGE,
    details: {
      bucket,
      retryAfterSeconds: decision.retryAfterSeconds,
      limit: decision.limit,
      windowMs: decision.resetAtMs - Date.now(),
    },
  })
}

/**
 * Rate limiter API per IP dengan dua bucket: `default` dan `heavy`.
 *
 * Dipasang sebagai hook `onRequest` sehingga permintaan berlebih ditolak
 * sebelum menyentuh autentikasi maupun driver database.
 * Dapat dinonaktifkan dengan env `DATAPRO_RATE_LIMIT_ENABLED=false`.
 */
export function registerApiRateLimiter(
  app: FastifyInstance,
  options: ApiRateLimiterOptions = {},
): void {
  const envDisabled = process.env.DATAPRO_RATE_LIMIT_ENABLED === 'false'
  if (options.enabled === false || envDisabled) return

  const windowMs = options.windowMs ?? 60_000
  const limiters = {
    default: new SlidingWindowLimiter(options.defaultMax ?? 600, windowMs),
    heavy: new SlidingWindowLimiter(options.heavyMax ?? 120, windowMs),
  }
  const skipPaths = new Set(options.skipPaths ?? DEFAULT_SKIP_PATHS)

  app.addHook('onRequest', async (request, reply) => {
    const method = request.method.toUpperCase()
    if (method === 'OPTIONS' || method === 'HEAD') return

    const pathname = request.url.split('?')[0] ?? ''
    if (skipPaths.has(pathname)) return

    // Sejak v1.0.0 server juga menyajikan UI hasil build. Aset statis bukan
    // panggilan API: jangan ikut menghabiskan kuota (satu halaman bisa memuat
    // puluhan berkas) dan jangan kirim header X-RateLimit untuknya.
    if (!pathname.startsWith('/api') && !pathname.startsWith('/ws')) return

    const bucket = classifyBucketGroup(pathname)
    const decision = limiters[bucket].consume(
      `${resolveClientKey(request)}|${bucket}`,
    )

    reply.header('X-RateLimit-Limit', String(decision.limit))
    reply.header('X-RateLimit-Remaining', String(decision.remaining))
    reply.header('X-RateLimit-Reset', String(Math.ceil(decision.resetAtMs / 1000)))
    reply.header('X-RateLimit-Bucket', bucket)

    if (!decision.allowed) {
      return sendRateLimited(reply, decision, bucket)
    }
  })

  app.addHook('onClose', async () => {
    limiters.default.resetAll()
    limiters.heavy.resetAll()
  })
}
