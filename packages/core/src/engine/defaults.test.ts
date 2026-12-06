import { describe, expect, it } from 'vitest'
import { ENGINE_DEFAULT_PORTS } from '@datapro/shared'
import {
  CONNECTION_DEFAULTS,
  applyEngineDefaults,
  connectionDefaultsFor,
} from './defaults.js'

describe('CONNECTION_DEFAULTS', () => {
  it('konsisten dengan ENGINE_DEFAULT_PORTS di @datapro/shared', () => {
    for (const [engine, defaults] of Object.entries(CONNECTION_DEFAULTS)) {
      expect(defaults.port, engine).toBe(
        ENGINE_DEFAULT_PORTS[engine as keyof typeof ENGINE_DEFAULT_PORTS],
      )
    }
  })

  it('SQLite berbasis file: tanpa SSH/SSL dan auth lokal', () => {
    const sqlite = connectionDefaultsFor('sqlite')
    expect(sqlite.requiresFilePath).toBe(true)
    expect(sqlite.supportsSsh).toBe(false)
    expect(sqlite.supportsSsl).toBe(false)
    expect(sqlite.authMode).toBe('local')
    expect(sqlite.port).toBe(0)
  })

  it('engine server memakai auth password/opsional', () => {
    expect(connectionDefaultsFor('postgresql').username).toBe('postgres')
    expect(connectionDefaultsFor('mysql').username).toBe('root')
    expect(connectionDefaultsFor('mongodb').authMode).toBe('optional')
    expect(connectionDefaultsFor('redis').database).toBe('0')
    expect(connectionDefaultsFor('mongodb').supportsSsl).toBe(true)
  })
})

describe('applyEngineDefaults', () => {
  it('memakai default saat form masih kosong', () => {
    expect(applyEngineDefaults('postgresql')).toEqual({
      host: '127.0.0.1',
      port: 5432,
      database: 'postgres',
      username: 'postgres',
    })
    expect(applyEngineDefaults('sqlite')).toEqual({
      host: 'localhost',
      port: 0,
      database: 'main',
      username: 'local',
    })
  })

  it('membuang placeholder milik engine sebelumnya', () => {
    // main milik SQLite → tidak boleh terbawa ke MySQL
    const toMysql = applyEngineDefaults('mysql', { database: 'main', host: '127.0.0.1' })
    expect(toMysql.database).toBe('')
    expect(toMysql.username).toBe('root')

    // 0 milik Redis → MySQL juga membuangnya
    expect(applyEngineDefaults('mysql', { database: '0' }).database).toBe('')

    // sebaliknya, engine bernilai default eksplisit
    expect(applyEngineDefaults('redis', { database: 'produksi' }).database).toBe('0')
    expect(applyEngineDefaults('mongodb', { database: '' }).database).toBe('test')
  })

  it('mempertahankan database & host yang diketik pengguna', () => {
    const result = applyEngineDefaults('postgresql', {
      database: 'penjualan',
      host: 'db.internal',
    })
    expect(result.database).toBe('penjualan')
    expect(result.host).toBe('db.internal')
    expect(result.port).toBe(5432)
  })

  it('host localhost dari SQLite tidak terbawa ke engine server', () => {
    expect(applyEngineDefaults('mysql', { host: 'localhost' }).host).toBe('127.0.0.1')
    expect(applyEngineDefaults('sqlite', { host: 'db.internal' }).host).toBe('localhost')
  })

  it('port selalu mengikuti engine (string kosong tetap jadi angka)', () => {
    expect(applyEngineDefaults('mariadb', { port: '' }).port).toBe(3306)
    expect(typeof applyEngineDefaults('mysql').port).toBe('number')
  })
})
