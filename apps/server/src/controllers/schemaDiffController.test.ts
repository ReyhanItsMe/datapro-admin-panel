import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { TableMetadata } from '@datapro/contracts'
import { generateBlowfishSecret } from '@datapro/security'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'
import { buildSchemaDiff } from './schemaDiffController.js'

function makeMetadata(
  tableName: string,
  columns: TableMetadata['columns'],
  overrides: Partial<TableMetadata> = {},
): TableMetadata {
  return {
    connectionId: 'conn-1',
    database: 'main',
    tableName,
    rowCount: 0,
    sizeLabel: '0 B',
    collation: 'utf8',
    columns,
    indexes: [],
    foreignKeys: [],
    ...overrides,
  }
}

const baseColumn = {
  nullable: true,
  defaultValue: '',
  comment: '',
}

describe('buildSchemaDiff (unit)', () => {
  it('menandai dua tabel identik', () => {
    const meta = makeMetadata('users', [
      { ...baseColumn, name: 'id', dataType: 'INTEGER', nullable: false, key: 'PK' },
      { ...baseColumn, name: 'email', dataType: 'TEXT' },
    ])
    const diff = buildSchemaDiff(meta, makeMetadata('users', meta.columns), 'sqlite', 'sqlite')
    expect(diff.identical).toBe(true)
    expect(diff.columns.added).toHaveLength(0)
    expect(diff.ddlPreview).toHaveLength(0)
    expect(diff.engine.sameEngine).toBe(true)
  })

  it('mendeteksi kolom tambahan, hilang, dan berubah beserta DDL', () => {
    const source = makeMetadata('users', [
      { ...baseColumn, name: 'id', dataType: 'INTEGER', nullable: false, key: 'PK' },
      { ...baseColumn, name: 'full_name', dataType: 'TEXT', nullable: false },
      { ...baseColumn, name: 'email', dataType: 'VARCHAR(120)' },
    ])
    const target = makeMetadata('users', [
      { ...baseColumn, name: 'id', dataType: 'INTEGER', nullable: false, key: 'PK' },
      { ...baseColumn, name: 'email', dataType: 'TEXT' },
      { ...baseColumn, name: 'legacy_flag', dataType: 'INTEGER' },
    ])

    const diff = buildSchemaDiff(source, target, 'postgresql', 'postgresql')
    expect(diff.identical).toBe(false)
    expect(diff.columns.added.map((c) => c.name)).toEqual(['full_name'])
    expect(diff.columns.removed.map((c) => c.name)).toEqual(['legacy_flag'])
    expect(diff.columns.changed[0]?.column).toBe('email')
    expect(diff.columns.changed[0]?.fields).toContain('dataType')

    const ddl = diff.ddlPreview.join('\n')
    expect(ddl).toContain('ADD COLUMN "full_name"')
    expect(ddl).toContain('DROP COLUMN "legacy_flag"')
    expect(ddl).toContain('ALTER COLUMN "email" TYPE VARCHAR(120)')
  })

  it('memakai sintaks MODIFY COLUMN untuk MySQL dan menandai SQLite rebuild', () => {
    const source = makeMetadata('users', [
      { ...baseColumn, name: 'email', dataType: 'VARCHAR(255)' },
    ])
    const target = makeMetadata('users', [
      { ...baseColumn, name: 'email', dataType: 'TEXT' },
    ])

    const mysqlDiff = buildSchemaDiff(source, target, 'mysql', 'mysql')
    expect(mysqlDiff.ddlPreview[0]).toContain('MODIFY COLUMN `email` VARCHAR(255)')

    const sqliteDiff = buildSchemaDiff(source, target, 'sqlite', 'sqlite')
    expect(sqliteDiff.ddlPreview.join('\n')).toContain('rebuild tabel')
  })

  it('memberi catatan saat engine berbeda dan indeks tidak sinkron', () => {
    const source = makeMetadata(
      'users',
      [{ ...baseColumn, name: 'id', dataType: 'INTEGER' }],
      { indexes: [{ name: 'idx_users_id', columns: 'id', type: 'BTREE', unique: false }] },
    )
    const target = makeMetadata(
      'users',
      [{ ...baseColumn, name: 'id', dataType: 'INTEGER' }],
      { indexes: [{ name: 'users_pkey', columns: 'id', type: 'BTREE', unique: true }] },
    )

    const diff = buildSchemaDiff(source, target, 'postgresql', 'mysql')
    expect(diff.engine.sameEngine).toBe(false)
    expect(diff.indexes.onlyInSource).toEqual(['idx_users_id'])
    expect(diff.indexes.onlyInTarget).toEqual(['users_pkey'])
    expect(diff.notes.join(' ')).toContain('Engine berbeda')
    expect(diff.identical).toBe(false)
  })
})

let storageDir = ''
let app: FastifyInstance
let connectionId = ''
let cookies: Record<string, string> = {}
let headers: Record<string, string> = {}

beforeAll(async () => {
  storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-diff-test-'))
  const config: RuntimeConfig = {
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
  app = createServer({ getConfig: () => config })

  const login = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { username: 'root', password: '' },
  })
  cookies = {
    datapro_session: login.cookies[0]?.value ?? '',
    datapro_csrf: login.cookies[1]?.value ?? '',
  }
  headers = { 'x-csrf-token': cookies.datapro_csrf ?? '' }

  const file = await app.inject({
    method: 'POST',
    url: '/api/v1/fs/sqlite-create',
    cookies,
    headers,
    payload: { dir: storageDir, fileName: 'schema-diff', withSampleData: false },
  })

  const conn = await app.inject({
    method: 'POST',
    url: '/api/v1/connections',
    cookies,
    headers,
    payload: {
      name: 'Schema Diff SQLite',
      engine: 'sqlite',
      group: 'Local',
      database: 'main',
      filePath: file.json().data.filePath,
      ssl: false,
    },
  })
  connectionId = conn.json().data.id
  await app.inject({
    method: 'POST',
    url: `/api/v1/connections/${connectionId}/connect`,
    cookies,
    headers,
  })

  for (const sql of [
    'CREATE TABLE diff_source (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL)',
    'CREATE TABLE diff_target (id INTEGER PRIMARY KEY, name TEXT)',
  ]) {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/query`,
      cookies,
      headers,
      payload: { query: sql },
    })
    expect(res.statusCode).toBe(200)
  }
})

afterAll(async () => {
  await app.close()
  fs.rmSync(storageDir, { recursive: true, force: true })
})

describe('POST /connections/:id/schema-diff', () => {
  it('membandingkan dua tabel pada koneksi yang sama', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/schema-diff`,
      cookies,
      headers,
      payload: {
        source: { table: 'diff_source' },
        target: { table: 'diff_target' },
      },
    })
    expect(res.statusCode).toBe(200)
    const data = res.json().data
    expect(data.identical).toBe(false)
    expect(data.columns.added.map((c: { name: string }) => c.name)).toContain(
      'full_name',
    )
    expect(data.columns.removed.map((c: { name: string }) => c.name)).toContain(
      'name',
    )
    expect(data.ddlPreview[0]).toContain('ALTER TABLE')
    expect(data.source.table).toBe('diff_source')
    expect(data.target.table).toBe('diff_target')
  })

  it('menolak payload tanpa nama tabel', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/schema-diff`,
      cookies,
      headers,
      payload: { source: {}, target: { table: 'diff_target' } },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('VALIDATION_ERROR')
  })

  it('mengembalikan 404 saat koneksi target tidak dikenal', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/schema-diff`,
      cookies,
      headers,
      payload: {
        source: { table: 'diff_source' },
        target: { table: 'diff_target', connectionId: 'conn-hilang' },
      },
    })
    expect(res.statusCode).toBe(404)
    expect(res.json().code).toBe('NOT_FOUND')
  })
})
