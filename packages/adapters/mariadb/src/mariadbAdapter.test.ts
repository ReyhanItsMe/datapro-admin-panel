import type { ConnectionConfig } from '@datapro/contracts'
import type { Connection, Pool, PoolConnection } from 'mysql2/promise'
import { describe, expect, it, vi } from 'vitest'
import { MariaDbAdapter } from './mariadbAdapter.js'
import { buildMariadbConnectionOptions } from './mariadbConnection.js'
import { mapMariadbError } from './mariadbErrors.js'
import {
  describeMariadbCapabilities,
  parseMariadbVersion,
} from './mariadbVersion.js'

const config: ConnectionConfig = {
  id: 'conn-mariadb-1',
  name: 'MariaDB Produksi',
  engine: 'mariadb',
  group: 'Production',
  host: 'db.internal',
  port: 0,
  database: 'app_db',
  username: 'datapro',
  password: 'super-secret',
}

function createDriver(version: string, rows: Record<string, unknown>[] = []) {
  const querySpy = vi.fn(async (sql: string) => {
    if (sql === 'SELECT 1') return [[{ 1: 1 }], []]
    if (sql === 'SELECT VERSION() AS version') return [[{ version }], []]
    if (sql === 'SELECT id, email FROM users') return [rows, []]
    return [[], []]
  })

  const mockConn = {
    query: querySpy,
    end: vi.fn(async () => undefined),
    release: vi.fn(),
  } as unknown as Connection & PoolConnection

  const mockPool = {
    query: querySpy,
    getConnection: vi.fn(async () => mockConn),
    end: vi.fn(async () => undefined),
  } as unknown as Pool

  return {
    querySpy,
    mockPool,
    driver: {
      createConnection: vi.fn(async () => mockConn),
      createPool: vi.fn(() => mockPool),
    },
  }
}

describe('parseMariadbVersion', () => {
  it('membuang awalan kompatibilitas 5.5.5- milik MariaDB', () => {
    const version = parseMariadbVersion(
      '5.5.5-10.11.6-MariaDB-0+deb12u1',
    )
    expect(version.major).toBe(10)
    expect(version.minor).toBe(11)
    expect(version.patch).toBe(6)
    expect(version.label).toBe('MariaDB 10.11.6')
  })

  it('membaca versi tanpa awalan dan versi mayor baru (11.x)', () => {
    expect(parseMariadbVersion('10.4.28-MariaDB').label).toBe('MariaDB 10.4.28')
    expect(parseMariadbVersion('11.4.2-MariaDB-log').label).toBe(
      'MariaDB 11.4.2',
    )
  })

  it('kembali ke label apa adanya bila versi tidak terbaca', () => {
    const version = parseMariadbVersion('unknown-build')
    expect(version.major).toBe(0)
    expect(version.label).toBe('unknown-build')
    expect(describeMariadbCapabilities(version).supportsReturning).toBe(false)
  })
})

describe('describeMariadbCapabilities', () => {
  it('10.2.6 belum punya tipe JSON asli, 10.2.7 sudah', () => {
    expect(
      describeMariadbCapabilities(parseMariadbVersion('10.2.6-MariaDB'))
        .supportsJsonType,
    ).toBe(false)
    expect(
      describeMariadbCapabilities(parseMariadbVersion('10.2.7-MariaDB'))
        .supportsJsonType,
    ).toBe(true)
  })

  it('RETURNING baru ada sejak 10.5 dan sys schema sejak 10.6', () => {
    const v104 = describeMariadbCapabilities(
      parseMariadbVersion('10.4.28-MariaDB'),
    )
    expect(v104.supportsReturning).toBe(false)
    expect(v104.hasSysSchema).toBe(false)
    expect(v104.supportsSystemVersioning).toBe(true)

    const v105 = describeMariadbCapabilities(
      parseMariadbVersion('10.5.23-MariaDB'),
    )
    expect(v105.supportsReturning).toBe(true)
    expect(v105.hasSysSchema).toBe(false)

    const v106 = describeMariadbCapabilities(
      parseMariadbVersion('10.6.16-MariaDB'),
    )
    expect(v106.hasSysSchema).toBe(true)
    expect(v106.supportsAtomicDdl).toBe(true)
  })

  it('memperlakukan versi mayor di atas 10 sebagai server modern', () => {
    const caps = describeMariadbCapabilities(
      parseMariadbVersion('12.0.1-MariaDB'),
    )
    expect(caps.supportsReturning).toBe(true)
    expect(caps.supportsAtomicDdl).toBe(true)
  })
})

describe('buildMariadbConnectionOptions', () => {
  it('memakai port 3306, utf8mb4, dan dateStrings agar DATETIME tidak bergeser', () => {
    const options = buildMariadbConnectionOptions(config)
    expect(options.port).toBe(3306)
    expect(options.charset).toBe('utf8mb4')
    expect(options.dateStrings).toBe(true)
    expect(options.multipleStatements).toBe(false)
    expect(options.host).toBe('db.internal')
  })

  it('tetap membawa opsi TLS bila ssl=true', () => {
    const options = buildMariadbConnectionOptions({ ...config, ssl: true })
    expect(options.ssl).toEqual({
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    })
  })
})

describe('mapMariadbError', () => {
  it('memetakan kode error MariaDB ke pesan Bahasa Indonesia', () => {
    expect(
      mapMariadbError({ code: 'ER_ACCESS_DENIED_ERROR' }, 'fallback'),
    ).toContain('Akses ditolak')
    expect(mapMariadbError({ errno: 1049 }, 'fallback')).toContain(
      'Database tidak ditemukan',
    )
    expect(mapMariadbError({ errno: 1146 }, 'fallback')).toContain(
      'Tabel tidak ditemukan',
    )
    expect(mapMariadbError({ code: 'ER_LOCK_DEADLOCK' }, 'fallback')).toContain(
      'deadlock',
    )
  })

  it('memetakan error jaringan berdasarkan pesan bila kode tidak dikenal', () => {
    expect(
      mapMariadbError(new Error('connect ECONNREFUSED 10.0.0.5:3306'), 'fallback'),
    ).toContain('menolak koneksi')
  })

  it('memakai fallback untuk error yang tidak dikenal', () => {
    expect(mapMariadbError(new Error('aneh'), 'pesan cadangan')).toBe(
      'pesan cadangan',
    )
  })
})

describe('MariaDbAdapter', () => {
  it('melaporkan engine mariadb dan versi server yang sudah dibersihkan', async () => {
    const { driver } = createDriver('5.5.5-10.11.6-MariaDB-0+deb12u1')
    const adapter = new MariaDbAdapter({ driver })

    expect(adapter.engine).toBe('mariadb')

    const result = await adapter.testConnection(config)
    expect(result.ok).toBe(true)
    expect(result.serverVersion).toBe('MariaDB 10.11.6')
    expect(result.message).toContain('RETURNING')
  })

  it('menerjemahkan kegagalan testConnection ke pesan yang bisa ditindaklanjuti', async () => {
    const driver = {
      createConnection: vi.fn(async () => {
        throw Object.assign(
          new Error('connect ECONNREFUSED 127.0.0.1:3306'),
          { code: 'ECONNREFUSED' },
        )
      }),
      createPool: vi.fn(),
    }
    const adapter = new MariaDbAdapter({ driver })

    const result = await adapter.testConnection(config)
    expect(result.ok).toBe(false)
    expect(result.message).toContain('menolak koneksi')
  })

  it('mendeteksi kapabilitas setelah connect, lalu menghapusnya saat disconnect', async () => {
    const { driver } = createDriver('10.4.28-MariaDB')
    const adapter = new MariaDbAdapter({ driver })

    await adapter.connect(config)
    expect(adapter.isConnected(config.id)).toBe(true)
    expect(adapter.getServerVersion(config.id)?.major).toBe(10)
    expect(adapter.getCapabilities(config.id)).toMatchObject({
      supportsReturning: false,
      supportsSystemVersioning: true,
      hasSysSchema: false,
    })

    await adapter.disconnect(config.id)
    expect(adapter.isConnected(config.id)).toBe(false)
    expect(adapter.getCapabilities(config.id)).toBeNull()
  })

  it('meneruskan query ke pool dan mengembalikan baris apa adanya', async () => {
    const { driver } = createDriver('10.11.6-MariaDB', [
      { id: 1, email: 'admin@datapro.local' },
    ])
    const adapter = new MariaDbAdapter({ driver })
    await adapter.connect(config)

    const result = await adapter.executeQuery(
      config.id,
      'SELECT id, email FROM users',
    )
    expect(result.rows).toEqual([{ id: 1, email: 'admin@datapro.local' }])
  })

  it('menampilkan pesan akses ditolak saat connect gagal', async () => {
    const failingPool = {
      query: vi.fn(async () => {
        throw Object.assign(new Error('Access denied for user'), {
          code: 'ER_ACCESS_DENIED_ERROR',
        })
      }),
      getConnection: vi.fn(),
      end: vi.fn(async () => undefined),
    } as unknown as Pool

    const driver = {
      createConnection: vi.fn(),
      createPool: vi.fn(() => failingPool),
    }

    const adapter = new MariaDbAdapter({ driver })
    await expect(adapter.connect(config)).rejects.toThrow(/Akses ditolak/u)
    expect(adapter.isConnected(config.id)).toBe(false)
  })

  it('tetap terhubung walau deteksi versi gagal', async () => {
    const querySpy = vi.fn(async (sql: string) => {
      if (sql.startsWith('SELECT VERSION()')) {
        throw new Error('permission denied untuk VERSION()')
      }
      return [[], []]
    })
    const mockPool = {
      query: querySpy,
      getConnection: vi.fn(),
      end: vi.fn(async () => undefined),
    } as unknown as Pool
    const driver = {
      createConnection: vi.fn(),
      createPool: vi.fn(() => mockPool),
    }

    const adapter = new MariaDbAdapter({ driver })
    await adapter.connect(config)

    expect(adapter.isConnected(config.id)).toBe(true)
    expect(adapter.getCapabilities(config.id)).toBeNull()
  })
})
