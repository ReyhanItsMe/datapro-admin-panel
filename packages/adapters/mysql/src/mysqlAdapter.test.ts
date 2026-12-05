import type { ConnectionConfig } from '@datapro/contracts'
import type { Connection, Pool, PoolConnection } from 'mysql2/promise'
import { describe, expect, it, vi } from 'vitest'
import {
  MysqlAdapter,
  buildMysqlConnectionOptions,
  type MysqlDriver,
} from './mysqlAdapter.js'

const tidbConfig: ConnectionConfig = {
  id: 'conn-tidb-1',
  name: 'TiDB Cloud Serverless',
  engine: 'mysql',
  group: 'Production',
  host: 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
  port: 4000,
  database: 'app_db',
  username: '2xYz.root',
  password: 'super-secret-password',
  ssl: true,
}

describe('buildMysqlConnectionOptions', () => {
  it('enables TLS v1.2+ SSL options for TiDB Cloud and managed MySQL when ssl=true', () => {
    const opts = buildMysqlConnectionOptions(tidbConfig)
    expect(opts.host).toBe('gateway01.ap-southeast-1.prod.aws.tidbcloud.com')
    expect(opts.port).toBe(4000)
    expect(opts.ssl).toEqual({
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    })
  })
})

describe('MysqlAdapter', () => {
  it('tests connection, connects, lists databases & tables, inspects metadata, and queries', async () => {
    const querySpy = vi.fn(async (sql: string) => {
      if (sql === 'SELECT 1') return [[{ 1: 1 }], []]
      if (sql.startsWith('USE ')) return [{ affectedRows: 0 }, []]
      if (sql === 'SELECT VERSION() AS version') {
        return [[{ version: '8.0.11-TiDB-v7.5.1' }], []]
      }
      if (sql === 'SHOW DATABASES') {
        return [
          [
            { Database: 'information_schema' },
            { Database: 'app_db' },
            { Database: 'analytics_db' },
          ],
          [],
        ]
      }
      if (sql.startsWith('SHOW FULL TABLES FROM')) {
        return [
          [
            { Tables_in_app_db: 'users', Table_type: 'BASE TABLE' },
            { Tables_in_app_db: 'active_users', Table_type: 'VIEW' },
          ],
          [],
        ]
      }
      if (sql.includes('FROM information_schema.COLUMNS')) {
        return [
          [
            {
              columnName: 'id',
              columnType: 'bigint(20)',
              isNullable: 'NO',
              columnDefault: null,
              columnKey: 'PRI',
              columnComment: '',
            },
            {
              columnName: 'email',
              columnType: 'varchar(160)',
              isNullable: 'NO',
              columnDefault: null,
              columnKey: 'UNI',
              columnComment: 'User email',
            },
          ],
          [],
        ]
      }
      if (sql.includes('FROM information_schema.KEY_COLUMN_USAGE')) {
        return [[], []]
      }
      if (sql.startsWith('SHOW INDEX FROM')) {
        return [
          [
            {
              Key_name: 'PRIMARY',
              Column_name: 'id',
              Non_unique: 0,
              Index_type: 'BTREE',
            },
          ],
          [],
        ]
      }
      if (sql.includes('FROM information_schema.TABLES')) {
        return [
          [
            {
              tableRows: 42,
              totalBytes: 16384,
              tableCollation: 'utf8mb4_bin',
            },
          ],
          [],
        ]
      }
      if (sql === 'SELECT id, email FROM users') {
        return [
          [
            { id: 1n, email: 'admin@datapro.local' },
          ],
          [],
        ]
      }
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

    const driver: MysqlDriver = {
      createConnection: vi.fn(async () => mockConn),
      createPool: vi.fn(() => mockPool),
    }

    const adapter = new MysqlAdapter({ engine: 'mysql', driver })

    const testRes = await adapter.testConnection(tidbConfig)
    expect(testRes.ok).toBe(true)
    expect(testRes.serverVersion).toContain('TiDB')

    await adapter.connect(tidbConfig)
    expect(adapter.isConnected(tidbConfig.id)).toBe(true)

    const dbs = await adapter.listDatabases(tidbConfig.id)
    expect(dbs).toEqual(['app_db', 'analytics_db'])

    const tables = await adapter.listTables(tidbConfig.id, 'app_db')
    expect(tables).toEqual([
      { name: 'users', type: 'table' },
      { name: 'active_users', type: 'view' },
    ])

    const meta = await adapter.getTableMetadata(tidbConfig.id, 'users', 'app_db')
    expect(meta.rowCount).toBe(42)
    expect(meta.columns[0]?.key).toBe('PK')
    expect(meta.columns[1]?.key).toBe('UNI')

    const res = await adapter.executeQuery(
      tidbConfig.id,
      'SELECT id, email FROM users',
      { database: 'app_db' },
    )
    expect(res.rows[0]).toEqual({ id: 1, email: 'admin@datapro.local' })

    await adapter.disconnect(tidbConfig.id)
    expect(adapter.isConnected(tidbConfig.id)).toBe(false)
  })
})
