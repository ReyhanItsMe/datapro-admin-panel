import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret } from '@datapro/security'
import { afterEach, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'
import {
  SlidingWindowLimiter,
  classifyBucketGroup,
} from './apiRateLimiter.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
  }
})

function makeConfig(): RuntimeConfig {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-rl-test-'))
  tempDirs.push(storageDir)
  return {
    auth: {
      blowfishSecret: generateBlowfishSecret(),
      username: 'root',
      password: '',
      encryptedPassword: false,
      allowNoPassword: true,
      sessionTtlSeconds: 3600,
    },
    server: { host: '127.0.0.1', port: 8080 },
    storage: { dir: storageDir },
  }
}

describe('SlidingWindowLimiter', () => {
  it('mengizinkan sampai batas lalu menolak dengan retryAfter', () => {
    const limiter = new SlidingWindowLimiter(2, 1000)
    const first = limiter.consume('ip|default', 1_000)
    const second = limiter.consume('ip|default', 1_100)
    const third = limiter.consume('ip|default', 1_200)

    expect(first.allowed).toBe(true)
    expect(first.remaining).toBe(1)
    expect(second.allowed).toBe(true)
    expect(second.remaining).toBe(0)
    expect(third.allowed).toBe(false)
    expect(third.retryAfterSeconds).toBe(1)
    expect(third.resetAtMs).toBe(2_000)
  })

  it('membuka kembali kuota setelah jendela berakhir', () => {
    const limiter = new SlidingWindowLimiter(1, 1000)
    expect(limiter.consume('k', 0).allowed).toBe(true)
    expect(limiter.consume('k', 500).allowed).toBe(false)
    expect(limiter.consume('k', 1001).allowed).toBe(true)
  })

  it('memisahkan kuota per key dan mendukung reset/prune', () => {
    const limiter = new SlidingWindowLimiter(1, 1000)
    expect(limiter.consume('a', 0).allowed).toBe(true)
    expect(limiter.consume('b', 0).allowed).toBe(true)
    expect(limiter.consume('a', 10).allowed).toBe(false)
    expect(limiter.size).toBe(2)
    limiter.prune(5_000)
    expect(limiter.size).toBe(0)
    limiter.consume('a', 5_000)
    limiter.reset('a')
    expect(limiter.consume('a', 5_001).allowed).toBe(true)
  })
})

describe('classifyBucketGroup', () => {
  it('menandai endpoint berat secara terpisah dari endpoint umum', () => {
    expect(
      classifyBucketGroup('/api/v1/connections/abc/query'),
    ).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/backup')).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/export')).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/import/preview')).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/connections/abc/tables/users')).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/fs/browse')).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/plugins/runtime/erd/overview')).toBe('heavy')
    expect(classifyBucketGroup('/api/v1/system/health')).toBe('default')
    expect(classifyBucketGroup('/api/v1/monitoring/snapshot')).toBe('default')
  })
})

describe('rate limiter HTTP', () => {
  it('mengembalikan 429 RATE_LIMITED beserta header kuota setelah batas terlampaui', async () => {
    const app = createServer({
      getConfig: () => makeConfig(),
      rateLimit: { defaultMax: 2, heavyMax: 1, windowMs: 60_000 },
    })
    await app.ready()

    const first = await app.inject({ method: 'GET', url: '/api/v1/system/health' })
    const second = await app.inject({ method: 'GET', url: '/api/v1/system/health' })
    const third = await app.inject({ method: 'GET', url: '/api/v1/system/health' })

    expect(first.statusCode).toBe(200)
    expect(second.statusCode).toBe(200)
    expect(first.headers['x-ratelimit-limit']).toBe('2')
    expect(first.headers['x-ratelimit-bucket']).toBe('default')

    expect(third.statusCode).toBe(429)
    expect(third.headers['retry-after']).toBeDefined()
    const body = third.json()
    expect(body.success).toBe(false)
    expect(body.code).toBe('RATE_LIMITED')
    expect(body.details.bucket).toBe('default')

    await app.close()
  })

  it('memakai bucket heavy dengan kuota lebih ketat', async () => {
    const app = createServer({
      getConfig: () => makeConfig(),
      rateLimit: { defaultMax: 50, heavyMax: 1, windowMs: 60_000 },
    })
    await app.ready()

    const first = await app.inject({
      method: 'GET',
      url: '/api/v1/fs/browse',
    })
    const second = await app.inject({
      method: 'GET',
      url: '/api/v1/fs/browse',
    })

    expect(first.headers['x-ratelimit-bucket']).toBe('heavy')
    expect(second.statusCode).toBe(429)
    expect(second.json().details.bucket).toBe('heavy')

    await app.close()
  })

  it('menyertakan header keamanan pada setiap respons', async () => {
    const app = createServer({ getConfig: () => makeConfig() })
    await app.ready()

    const res = await app.inject({ method: 'GET', url: '/api/v1/system/health' })
    expect(res.statusCode).toBe(200)
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-frame-options']).toBe('DENY')
    expect(res.headers['referrer-policy']).toBe('no-referrer')
    expect(res.headers['x-permitted-cross-domain-policies']).toBe('none')
    expect(res.headers['cache-control']).toContain('no-store')

    await app.close()
  })
})
