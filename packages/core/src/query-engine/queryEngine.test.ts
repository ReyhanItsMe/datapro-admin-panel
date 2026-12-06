import { describe, expect, it } from 'vitest'
import {
  QUERY_TIMEOUT_DEFAULT_MS,
  QUERY_TIMEOUT_MAX_MS,
  QUERY_TIMEOUT_MIN_MS,
  QueryCancelledError,
  QueryEngine,
  QueryTimeoutError,
} from './index.js'

function createEngine(options: ConstructorParameters<typeof QueryEngine>[0] = {}) {
  return new QueryEngine({ now: () => 1_000, ...options })
}

describe('QueryEngine.resolveTimeout', () => {
  const engine = createEngine()

  it('memakai bawaan saat tidak disebutkan', () => {
    expect(engine.resolveTimeout()).toBe(QUERY_TIMEOUT_DEFAULT_MS)
    expect(engine.resolveTimeout(null)).toBe(QUERY_TIMEOUT_DEFAULT_MS)
    expect(engine.resolveTimeout(0)).toBe(QUERY_TIMEOUT_DEFAULT_MS)
  })

  it('menjepit ke rentang yang diizinkan', () => {
    expect(engine.resolveTimeout(50)).toBe(QUERY_TIMEOUT_MIN_MS)
    expect(engine.resolveTimeout(10_000_000)).toBe(QUERY_TIMEOUT_MAX_MS)
    expect(engine.resolveTimeout(5_000)).toBe(5_000)
    expect(engine.resolveTimeout(5_000.9)).toBe(5_000)
  })
})

describe('QueryEngine.run', () => {
  it('meneruskan nilai runner dan melepas entri setelah selesai', async () => {
    const engine = createEngine()
    const value = await engine.run({
      queryId: 'q1',
      connectionId: 'c1',
      runner: async () => ({ rowCount: 3 }),
    })

    expect(value).toEqual({ rowCount: 3 })
    expect(engine.activeCount()).toBe(0)
  })

  it('mendaftarkan kueri selama berjalan', async () => {
    const engine = createEngine()
    let snapshot: unknown[] = []

    await engine.run({
      queryId: 'q-aktif',
      connectionId: 'c1',
      timeoutMs: 5_000,
      runner: async () => {
        snapshot = engine.active()
        expect(engine.activeCount('c1')).toBe(1)
        expect(engine.activeCount('c2')).toBe(0)
        return true
      },
    })

    expect(snapshot).toEqual([
      { queryId: 'q-aktif', connectionId: 'c1', startedAt: 1_000, timeoutMs: 5_000 },
    ])
  })

  it('melempar QueryTimeoutError saat melewati batas waktu', async () => {
    const engine = createEngine({ defaultTimeoutMs: 10 })
    const lambat = () => new Promise<void>((resolve) => setTimeout(resolve, 80))

    await expect(
      engine.run({ queryId: 'q-lambat', connectionId: 'c1', runner: lambat }),
    ).rejects.toBeInstanceOf(QueryTimeoutError)

    await expect(
      engine.run({ queryId: 'q-lambat2', connectionId: 'c1', runner: lambat }),
    ).rejects.toThrow(/melewati batas waktu \(0 detik\)|melewati batas waktu/u)

    expect(engine.activeCount()).toBe(0)
  })

  it('menegakkan tenggat untuk driver sinkron yang memblokir event loop', async () => {
    let clock = 0
    const engine = new QueryEngine({
      now: () => clock,
      defaultTimeoutMs: 1_000,
      enforceDeadline: true,
    })

    // Runner sinkron: memajukan jam seperti kueri SQLite yang memblokir 13 detik.
    const error = await engine
      .run<number>({
        queryId: 'q-blokir',
        connectionId: 'c1',
        runner: () => {
          clock += 13_000
          return Promise.resolve(1)
        },
      })
      .catch((err: unknown) => err)

    expect(error).toBeInstanceOf(QueryTimeoutError)
    expect((error as QueryTimeoutError).elapsedMs).toBe(13_000)
    expect((error as QueryTimeoutError).timeoutMs).toBe(1_000)
    expect(engine.activeCount()).toBe(0)
  })

  it('enforceDeadline=false mengembalikan hasil apa adanya', async () => {
    let clock = 0
    const engine = new QueryEngine({
      now: () => clock,
      defaultTimeoutMs: 1_000,
      enforceDeadline: false,
    })

    await expect(
      engine.run({
        queryId: 'q-tanpa-tenggat',
        connectionId: 'c1',
        runner: () => {
          clock += 13_000
          return Promise.resolve('selesai')
        },
      }),
    ).resolves.toBe('selesai')
  })

  it('galat dari runner diteruskan tanpa dibungkus', async () => {
    const engine = createEngine()
    const boom = new Error('SQL salah')

    await expect(
      engine.run({
        queryId: 'q-gagal',
        connectionId: 'c1',
        runner: async () => {
          throw boom
        },
      }),
    ).rejects.toBe(boom)
  })
})

describe('QueryEngine.cancel', () => {
  it('membatalkan kueri yang sedang berjalan', async () => {
    const engine = createEngine()
    const promise = engine.run({
      queryId: 'q-batal',
      connectionId: 'c1',
      runner: () => new Promise<void>(() => {}),
    })

    await Promise.resolve()
    expect(engine.cancel('q-batal', 'c1')).toEqual({
      cancelled: true,
      reason: 'dibatalkan',
    })
    await expect(promise).rejects.toBeInstanceOf(QueryCancelledError)
    expect(engine.activeCount()).toBe(0)
  })

  it('menolak pembatalan lintas koneksi & kueri tak dikenal', () => {
    const engine = createEngine()
    expect(engine.cancel('tidak-ada')).toEqual({
      cancelled: false,
      reason: 'tidak-ditemukan',
    })

    const promise = engine.run({
      queryId: 'q-milik-c1',
      connectionId: 'c1',
      runner: () => new Promise<void>(() => {}),
    })
    void promise.catch(() => {})

    expect(engine.cancel('q-milik-c1', 'c2')).toEqual({
      cancelled: false,
      reason: 'koneksi-lain',
    })
    void promise.catch(() => {})
    engine.clear()
  })

  it('pesan pembatalan bisa disesuaikan', async () => {
    const engine = createEngine()
    const promise = engine.run({
      queryId: 'q-pesan',
      connectionId: 'c1',
      runner: () => new Promise<void>(() => {}),
    })
    void promise.catch(() => {})

    engine.cancel('q-pesan', undefined, 'Server berhenti.')
    await expect(promise).rejects.toThrow('Server berhenti.')
  })
})

describe('QueryEngine.clear', () => {
  it('menghentikan semua kueri aktif dan mengembalikan jumlahnya', async () => {
    const engine = createEngine()
    const pending = ['a', 'b', 'c'].map((id) => {
      const promise = engine.run({
        queryId: id,
        connectionId: 'c1',
        runner: () => new Promise<void>(() => {}),
      })
      void promise.catch(() => {})
      return promise
    })

    await Promise.resolve()
    expect(engine.activeCount()).toBe(3)
    expect(engine.clear()).toBe(3)
    expect(engine.activeCount()).toBe(0)
    await Promise.allSettled(pending)
  })

  it('queryId ganda menimpa entri lama tanpa galat', async () => {
    const engine = createEngine()
    const first = engine.run({
      queryId: 'sama',
      connectionId: 'c1',
      runner: () => new Promise<void>((resolve) => setTimeout(resolve, 30)),
    })
    const second = engine.run({
      queryId: 'sama',
      connectionId: 'c1',
      runner: async () => 'kedua',
    })

    await expect(second).resolves.toBe('kedua')
    await expect(first).resolves.toBeUndefined()
    expect(engine.activeCount()).toBe(0)
  })
})
