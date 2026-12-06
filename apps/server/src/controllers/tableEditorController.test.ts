import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret } from '@datapro/security'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'
import { buildKeyClause, toSqlLiteral } from './tableEditorController.js'

let storageDir = ''
let app: FastifyInstance
let connectionId = ''
let cookies: Record<string, string> = {}
let headers: Record<string, string> = {}

beforeAll(async () => {
  storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-te-test-'))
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
    payload: { dir: storageDir, fileName: 'table-editor', withSampleData: true },
  })
  const conn = await app.inject({
    method: 'POST',
    url: '/api/v1/connections',
    cookies,
    headers,
    payload: {
      name: 'Table Editor SQLite',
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
})

afterAll(async () => {
  await app.close()
  fs.rmSync(storageDir, { recursive: true, force: true })
})

const rowsUrl = () => `/api/v1/connections/${connectionId}/tables/users/rows`

describe('toSqlLiteral & buildKeyClause', () => {
  it('mengubah nilai JS menjadi literal SQL aman', () => {
    expect(toSqlLiteral('sqlite', null)).toBe('NULL')
    expect(toSqlLiteral('sqlite', 42)).toBe('42')
    expect(toSqlLiteral('sqlite', true)).toBe('TRUE')
    expect(toSqlLiteral('sqlite', "O'Brien")).toBe("'O''Brien'")
    expect(toSqlLiteral('postgresql', { a: 1 })).toBe(`'{"a":1}'`)
    expect(toSqlLiteral('mysql', 'a\\b')).toBe("'a\\\\b'")
  })

  it('membangun klausa kunci dengan quoting per engine', () => {
    expect(buildKeyClause('sqlite', { id: 3 })).toBe('"id" = 3')
    expect(buildKeyClause('mysql', { id: 3, email: null })).toBe(
      '`id` = 3 AND `email` IS NULL',
    )
    expect(() => buildKeyClause('sqlite', {})).toThrow()
  })
})

describe('Table Editor API (SQLite)', () => {
  it('menyisipkan baris baru dengan validasi kolom', async () => {
    const res = await app.inject({
      method: 'POST',
      url: rowsUrl(),
      cookies,
      headers,
      payload: {
        values: {
          full_name: 'Dewi Lestari',
          email: 'dewi@sekolah.sch.id',
          role: 'student',
        },
      },
    })
    expect(res.statusCode).toBe(201)
    expect(res.json().data.sql).toContain('INSERT INTO "users"')
    expect(res.json().data.affectedRows).toBeGreaterThanOrEqual(1)

    const check = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?search=Dewi`,
      cookies,
    })
    expect(check.json().data.rows).toHaveLength(1)
  })

  it('menolak kolom yang tidak ada pada tabel', async () => {
    const res = await app.inject({
      method: 'POST',
      url: rowsUrl(),
      cookies,
      headers,
      payload: { values: { kolom_hantu: 'x' } },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toContain('tidak dikenal')
  })

  it('memperbarui baris berdasarkan primary key', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: rowsUrl(),
      cookies,
      headers,
      payload: {
        key: { email: 'dewi@sekolah.sch.id' },
        values: { role: 'teacher' },
      },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.affectedRows).toBe(1)

    const check = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?search=Dewi`,
      cookies,
    })
    expect(check.json().data.rows[0].role).toBe('teacher')
  })

  it('menolak pembaruan tanpa kunci baris', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: rowsUrl(),
      cookies,
      headers,
      payload: { key: {}, values: { role: 'admin' } },
    })
    expect(res.statusCode).toBe(400)
  })

  it('menghapus baris berdasarkan kunci', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: rowsUrl(),
      cookies,
      headers,
      payload: { key: { email: 'dewi@sekolah.sch.id' } },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.sql).toContain('DELETE FROM "users"')

    const check = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?search=Dewi`,
      cookies,
    })
    expect(check.json().data.rows).toHaveLength(0)
  })
})

describe('Table Editor — operasi kolom', () => {
  it('menambah kolom baru, menolak duplikat, lalu mengganti nama & menghapusnya', async () => {
    const add = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/tables/users/columns`,
      cookies,
      headers,
      payload: { name: 'nickname', dataType: 'TEXT', nullable: true },
    })
    expect(add.statusCode).toBe(201)
    expect(add.json().data.sql).toContain('ADD COLUMN "nickname"')

    const duplicate = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/tables/users/columns`,
      cookies,
      headers,
      payload: { name: 'nickname', dataType: 'TEXT' },
    })
    expect(duplicate.statusCode).toBe(409)

    const rename = await app.inject({
      method: 'PATCH',
      url: `/api/v1/connections/${connectionId}/tables/users/columns/nickname`,
      cookies,
      headers,
      payload: { newName: 'alias' },
    })
    expect(rename.statusCode).toBe(200)
    expect(rename.json().data.sql).toContain('RENAME COLUMN "nickname" TO "alias"')

    const drop = await app.inject({
      method: 'DELETE',
      url: `/api/v1/connections/${connectionId}/tables/users/columns/alias`,
      cookies,
      headers,
    })
    expect(drop.statusCode).toBe(200)

    const columns = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/columns`,
      cookies,
    })
    const names = (columns.json().data.columns as Array<{ name: string }>).map(
      (column) => column.name,
    )
    expect(names).not.toContain('alias')
  })

  it('menolak nama kolom tidak valid dan kolom yang tidak ada', async () => {
    const invalid = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/tables/users/columns`,
      cookies,
      headers,
      payload: { name: 'nama kolom', dataType: 'TEXT' },
    })
    expect(invalid.statusCode).toBe(400)

    const missing = await app.inject({
      method: 'DELETE',
      url: `/api/v1/connections/${connectionId}/tables/users/columns/tidak_ada`,
      cookies,
      headers,
    })
    expect(missing.statusCode).toBe(404)
  })
})

describe('Table Editor — truncate', () => {
  beforeAll(async () => {
    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/query`,
      cookies,
      headers,
      payload: {
        query:
          'CREATE TABLE IF NOT EXISTS te_scratch (id INTEGER PRIMARY KEY, note TEXT); INSERT INTO te_scratch (note) VALUES (\'a\'), (\'b\');',
      },
    })
  })

  it('menolak truncate tanpa konfirmasi', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/tables/te_scratch/truncate`,
      cookies,
      headers,
      payload: {},
    })
    expect(res.statusCode).toBe(400)
  })

  it('mengosongkan tabel dengan konfirmasi (SQLite memakai DELETE FROM)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/tables/te_scratch/truncate`,
      cookies,
      headers,
      payload: { confirm: true },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.sql).toBe('DELETE FROM "te_scratch";')

    const rows = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/te_scratch/rows`,
      cookies,
    })
    expect(rows.json().data.rows).toHaveLength(0)
  })
})
