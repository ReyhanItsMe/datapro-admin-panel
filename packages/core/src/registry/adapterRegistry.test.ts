import type { DatabaseAdapter, DatabaseEngineId } from '@datapro/contracts'
import { describe, expect, it, vi } from 'vitest'
import { AdapterRegistry } from './adapterRegistry.js'

function fakeAdapter(engine: DatabaseEngineId): DatabaseAdapter {
  return {
    engine,
    testConnection: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    isConnected: vi.fn(() => false),
    listDatabases: vi.fn(async () => []),
    listTables: vi.fn(async () => []),
    getTableMetadata: vi.fn(),
    executeQuery: vi.fn(),
  } as unknown as DatabaseAdapter
}

describe('AdapterRegistry', () => {
  it('membuat adapter secara malas dan meng-cache satu instance per engine', () => {
    const factory = vi.fn(() => fakeAdapter('mysql'))
    const registry = new AdapterRegistry([['mysql', factory]])

    expect(factory).not.toHaveBeenCalled()
    const first = registry.get('mysql')
    const second = registry.get('mysql')

    expect(factory).toHaveBeenCalledTimes(1)
    expect(first).toBe(second)
    expect(first?.engine).toBe('mysql')
  })

  it('mengembalikan null untuk engine yang belum terdaftar', () => {
    const registry = new AdapterRegistry()
    expect(registry.get('redis')).toBeNull()
    expect(registry.has('redis')).toBe(false)
  })

  it('mendaftarkan engine baru dan menampilkan daftar terurut', () => {
    const registry = new AdapterRegistry()
    registry
      .register('postgresql', () => fakeAdapter('postgresql'))
      .register('mysql', () => fakeAdapter('mysql'))
      .register('mariadb', () => fakeAdapter('mariadb'))

    expect(registry.listEngines()).toEqual(['mariadb', 'mysql', 'postgresql'])
    expect(registry.has('mariadb')).toBe(true)
  })

  it('membuang instance lama ketika engine didaftarkan ulang', () => {
    const registry = new AdapterRegistry([['sqlite', () => fakeAdapter('sqlite')]])
    const before = registry.get('sqlite')

    const replacement = vi.fn(() => fakeAdapter('sqlite'))
    registry.register('sqlite', replacement)
    const after = registry.get('sqlite')

    expect(after).not.toBe(before)
    expect(replacement).toHaveBeenCalledTimes(1)
  })

  it('reset membuang instance tetapi pabrik tetap terdaftar', () => {
    const factory = vi.fn(() => fakeAdapter('redis'))
    const registry = new AdapterRegistry([['redis', factory]])

    registry.get('redis')
    registry.reset('redis')
    registry.get('redis')

    expect(factory).toHaveBeenCalledTimes(2)
    expect(registry.has('redis')).toBe(true)
  })

  it('resetAll membuang semua instance sekaligus', () => {
    const mysqlFactory = vi.fn(() => fakeAdapter('mysql'))
    const mongoFactory = vi.fn(() => fakeAdapter('mongodb'))
    const registry = new AdapterRegistry([
      ['mysql', mysqlFactory],
      ['mongodb', mongoFactory],
    ])

    registry.get('mysql')
    registry.get('mongodb')
    registry.resetAll()
    registry.get('mysql')

    expect(mysqlFactory).toHaveBeenCalledTimes(2)
    expect(mongoFactory).toHaveBeenCalledTimes(1)
  })
})
