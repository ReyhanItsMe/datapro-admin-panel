interface AttemptRecord {
  count: number
  windowStartMs: number
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export class LoginRateLimiter {
  private readonly maxAttempts: number
  private readonly windowMs: number
  private readonly records = new Map<string, AttemptRecord>()

  constructor(maxAttempts = 10, windowMs = 5 * 60 * 1000) {
    this.maxAttempts = maxAttempts
    this.windowMs = windowMs
  }

  check(key: string): RateLimitResult {
    const now = Date.now()
    const record = this.records.get(key)
    if (!record || now - record.windowStartMs >= this.windowMs) {
      return {
        allowed: true,
        remaining: this.maxAttempts,
        retryAfterSeconds: 0,
      }
    }

    if (record.count >= this.maxAttempts) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((record.windowStartMs + this.windowMs - now) / 1000),
      )
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      }
    }

    return {
      allowed: true,
      remaining: this.maxAttempts - record.count,
      retryAfterSeconds: 0,
    }
  }

  recordFailure(key: string): RateLimitResult {
    const now = Date.now()
    const existing = this.records.get(key)
    if (!existing || now - existing.windowStartMs >= this.windowMs) {
      this.records.set(key, { count: 1, windowStartMs: now })
      return {
        allowed: true,
        remaining: Math.max(0, this.maxAttempts - 1),
        retryAfterSeconds: 0,
      }
    }

    existing.count += 1
    this.records.set(key, existing)
    return this.check(key)
  }

  reset(key: string): void {
    this.records.delete(key)
  }
}
