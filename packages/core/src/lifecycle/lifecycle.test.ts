import { describe, expect, it, vi } from 'vitest'
import { LifecycleManager } from './index.js'

function createManager(overrides: { defaultTimeoutMs?: number } = {}) {
  let clock = 0
  const logs: string[] = []
  const manager = new LifecycleManager({
    defaultTimeoutMs: overrides.defaultTimeoutMs ?? 1000,
    now: () => (clock += 5),
    log: (level, message) => logs.push(`${level}: ${message}`),
  })
  return { manager, logs }
}

describe('LifecycleManager', () => {
  it('menjalankan langkah start sesuai urutan pendaftaran', async () => {
    const { manager } = createManager()
    const order: string[] = []
    manager.onStart('a', () => order.push('a'))
    manager.onStart('b', async () => {
      order.push('b')
    })
    manager.onStart('c', () => order.push('c'))

    const report = await manager.start()

    expect(order).toEqual(['a', 'b', 'c'])
    expect(report).toMatchObject({
      ok: true,
      ran: ['a', 'b', 'c'],
      failures: [],
      skipped: [],
    })
    expect(manager.state).toBe('started')
  })

  it('menjalankan langkah stop dengan urutan LIFO', async () => {
    const { manager } = createManager()
    const order: string[] = []
    manager.onStop('db', () => order.push('db'))
    manager.onStop('tunnel', () => order.push('tunnel'))
    manager.onStop('scheduler', () => order.push('scheduler'))

    await manager.start()
    await manager.stop()

    expect(order).toEqual(['scheduler', 'tunnel', 'db'])
    expect(manager.state).toBe('stopped')
  })

  it('satu langkah gagal tidak menghentikan langkah lain', async () => {
    const { manager, logs } = createManager()
    const ran: string[] = []
    manager.onStop('pertama', () => ran.push('pertama'))
    manager.onStop(
      'rusak',
      () => {
        throw new Error('gagal menutup tunnel')
      },
    )
    manager.onStop('ketiga', () => ran.push('ketiga'))

    const report = await manager.stop()

    expect(report.ok).toBe(false)
    expect(report.failures).toHaveLength(1)
    expect(report.failures[0]?.name).toBe('rusak')
    expect(report.failures[0]?.error.message).toBe('gagal menutup tunnel')
    expect(ran).toEqual(['ketiga', 'pertama'])
    expect(logs.some((line) => line.startsWith('error:'))).toBe(true)
  })

  it('continueOnError=false menghentikan sisa langkah dan menandainya skipped', async () => {
    const { manager } = createManager()
    manager.onStop('a', () => undefined)
    manager.onStop(
      'wajib',
      () => {
        throw new Error('kritis')
      },
      { continueOnError: false },
    )
    manager.onStop('c', () => undefined)

    const report = await manager.stop()

    // Urutan stop adalah LIFO: `c` jalan lebih dulu, `wajib` gagal, `a` dilewati.
    expect(report.ran).toEqual(['c'])
    expect(report.skipped).toEqual(['a'])
    expect(report.failures.map((failure) => failure.name)).toEqual(['wajib'])
  })

  it('menghormati batas waktu per langkah', async () => {
    const { manager } = createManager({ defaultTimeoutMs: 10 })
    manager.onStop('lambat', () => new Promise<void>((resolve) => setTimeout(resolve, 60)), {
      timeoutMs: 10,
    })

    const report = await manager.stop()

    expect(report.ok).toBe(false)
    expect(report.failures[0]?.error.message).toContain('melewati batas waktu')
  })

  it('start/stop bersifat idempoten', async () => {
    const { manager } = createManager()
    const startSpy = vi.fn()
    manager.onStart('sekali', startSpy)

    await manager.start()
    await manager.start()
    expect(startSpy).toHaveBeenCalledTimes(1)

    await manager.stop()
    const second = await manager.stop()
    expect(second).toMatchObject({ ok: true, ran: [] })
  })

  it('pendaftaran ganda / nama kosong ditolak', () => {
    const { manager } = createManager()
    manager.onStart('sama', () => undefined)
    expect(() => manager.onStart('sama', () => undefined)).toThrow(/sudah terdaftar/u)
    expect(() =>
      manager.onStop('bukan-fungsi', 'x' as unknown as () => void),
    ).toThrow(/harus berupa fungsi/u)
  })

  it('unsubscribe melepas langkah', async () => {
    const { manager } = createManager()
    const spy = vi.fn()
    const unsubscribe = manager.onStart('sementara', spy)
    unsubscribe()

    await manager.start()
    expect(spy).not.toHaveBeenCalled()
  })
})
