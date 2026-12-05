import type { ConnectionConfig } from '@datapro/contracts'
import { describe, expect, it, vi } from 'vitest'
import {
  PostgresAdapter,
  buildPostgresPoolConfig,
  type PostgresDriver,
  type PostgresPoolLike,
} from './postgresqlAdapter.js'

const sampleConfig: ConnectionConfig = {
  id: 'pg-test-1',
  name: 'Local PG',
  engine: 'postgresql',
  group: 'Local',
  host: '127.0.0.1',
  port: 5432,
  database: 'app_db',
  username: 'postgres',
  password: 'secret',
  ssl: false,
}

describe('PostgresAdapter', () => {
  it('builds pool options with optional ssl', () => {
    const localOpts = buildPostgresPoolConfig(sampleConfig)
    expect(localOpts.host).toBe('127.0.0.1')
    expect(localOpts.port).toBe(5432)
    expect(localOpts.ssl).toBeUndefined()

    const cloudOpts = buildPostgresPoolConfig({
      ...sampleConfig,
      ssl: true,
    })
    expect(cloudOpts.ssl).toEqual({ rejectUnauthorized: false })
  })

  it('connects, lists databases/tables, inspects metadata, and executes query', async () => {
    const queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('SELECT version()')) {
        return { rows: [{ version: 'PostgreSQL 16.4 on x86_64' }], fields: [], rowCount: 1, command: 'SELECT' }
      }
      if (sql.includes('SELECT 1')) {
        return { rows: [{ '?column?': 1 }], fields: [], rowCount: 1, command: 'SELECT' }
      }
      if (sql.includes('FROM pg_database')) {
        return {
          rows: [{ datname: 'app_db' }, { datname: 'postgres' }],
          fields: [],
          rowCount: 2,
          command: 'SELECT',
        }
      }
      if (sql.includes('FROM information_schema.tables')) {
        return {
          rows: [
            { table_schema: 'public', table_name: 'users', table_type: 'BASE TABLE' },
            { table_schema: 'audit', table_name: 'logs', table_type: 'VIEW' },
          ],
          fields: [],
          rowCount: 2,
          command: 'SELECT',
        }
      }
      if (sql.includes('FROM information_schema.columns')) {
        return {
          rows: [
            {
              column_name: 'id',
              data_type: 'integer',
              udt_name: 'int4',
              is_nullable: 'NO',
              column_default: "nextval('users_id_seq'::regclass)",
            },
          ],
          fields: [],
          rowCount: 1,
          command: 'SELECT',
        }
      }
      if (sql.includes('FROM information_schema.table_constraints')) {
        return {
          rows: [
            {
              constraint_name: 'users_pkey',
              constraint_type: 'PRIMARY KEY',
              column_name: 'id',
              foreign_table_name: null,
              foreign_column_name: null,
              delete_rule: null,
            },
          ],
          fields: [],
          rowCount: 1,
          command: 'SELECT',
        }
      }
      if (sql.includes('FROM pg_class t')) {
        return {
          rows: [
            {
              index_name: 'users_pkey',
              is_unique: true,
              access_method: 'btree',
              column_names: 'id',
            },
          ],
          fields: [],
          rowCount: 1,
          command: 'SELECT',
        }
      }
      if (sql.includes('pg_total_relation_size')) {
        return {
          rows: [{ total_bytes: '16384', est_rows: '42' }],
          fields: [],
          rowCount: 1,
          command: 'SELECT',
        }
      }
      return {
        rows: [{ id: BigInt(1), created_at: new Date('2026-01-01T00:00:00.000Z') }],
        fields: [{ name: 'id' }, { name: 'created_at' }] as never,
        rowCount: 1,
        command: 'SELECT',
      }
    })

    const fakePool: PostgresPoolLike = {
      query: queryMock,
      end: vi.fn(async () => undefined),
    }
    const driver: PostgresDriver = {
      createPool: () => fakePool,
    }

    const adapter = new PostgresAdapter({ driver })
    const testRes = await adapter.testConnection(sampleConfig)
    expect(testRes.ok).toBe(true)
    expect(testRes.serverVersion).toBe('PostgreSQL 16.4')

    await adapter.connect(sampleConfig)
    expect(adapter.isConnected(sampleConfig.id)).toBe(true)

    const dbs = await adapter.listDatabases(sampleConfig.id)
    expect(dbs).toEqual(['app_db', 'postgres'])

    const tables = await adapter.listTables(sampleConfig.id)
    expect(tables).toEqual([
      { name: 'users', type: 'table' },
      { name: 'audit.logs', type: 'view' },
    ])

    const meta = await adapter.getTableMetadata(sampleConfig.id, 'users')
    expect(meta.rowCount).toBe(42)
    expect(meta.sizeLabel).toBe('16.0 KB')
    expect(meta.columns[0]?.key).toBe('PK')

    const res = await adapter.executeQuery(
      sampleConfig.id,
      'SELECT id, created_at FROM users;',
    )
    expect(res.columns).toEqual(['id', 'created_at'])
    expect(res.rows[0]).toEqual({
      id: 1,
      created_at: '2026-01-01T00:00:00.000Z',
    })

    await adapter.disconnect(sampleConfig.id)
    expect(adapter.isConnected(sampleConfig.id)).toBe(false)
  })
})
