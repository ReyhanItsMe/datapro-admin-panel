import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret } from '@datapro/security'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'

let storageDir = ''
let app: FastifyInstance
let connectionId = ''
let cookies: Record<string, string> = {}
let headers: Record<string, string> = {}

beforeAll(async () => {
  storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-prd-test-'))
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
  expect(login.statusCode).toBe(200)
  cookies = {
    datapro_session: login.cookies[0]?.value ?? '',
    datapro_csrf: login.cookies[1]?.value ?? '',
  }
  headers = { 'x-csrf-token': cookies.datapro_csrf ?? '' }

  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/fs/sqlite-create',
    cookies,
    headers,
    payload: { dir: storageDir, fileName: 'prd-compat', withSampleData: true },
  })
  expect(created.statusCode).toBe(201)

  const conn = await app.inject({
    method: 'POST',
    url: '/api/v1/connections',
    cookies,
    headers,
    payload: {
      name: 'PRD Compat SQLite',
      engine: 'sqlite',
      group: 'Local',
      database: 'main',
      filePath: created.json().data.filePath,
      ssl: false,
    },
  })
  expect(conn.statusCode).toBe(201)
  connectionId = conn.json().data.id

  const connect = await app.inject({
    method: 'POST',
    url: `/api/v1/connections/${connectionId}/connect`,
    cookies,
    headers,
  })
  expect(connect.statusCode).toBe(200)
})

afterAll(async () => {
  await app.close()
  fs.rmSync(storageDir, { recursive: true, force: true })
})

describe('GET /connections/:id/tables/:table/columns', () => {
  it('mengembalikan kolom beserta penanda primary key & index', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/columns`,
      cookies,
    })
    expect(res.statusCode).toBe(200)
    const data = res.json().data
    expect(data.tableName).toBe('users')
    expect(data.columnCount).toBeGreaterThan(0)
    expect(data.primaryKey).toContain('id')
    const idColumn = (data.columns as Array<{
      name: string
      primaryKey: boolean
      indexed: boolean
      unique: boolean
    }>).find((column) => column.name === 'id')!
    expect(idColumn.primaryKey).toBe(true)

    const emailColumn = (data.columns as Array<{
      name: string
      primaryKey: boolean
      indexed: boolean
      unique: boolean
    }>).find((column) => column.name === 'email')!
    expect(emailColumn.indexed).toBe(true)
    expect(emailColumn.unique).toBe(true)
  })

  it('mengembalikan 400 untuk tabel yang tidak eksis', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/tabel_hilang/columns`,
      cookies,
    })
    expect(res.statusCode).toBeGreaterThanOrEqual(400)
    expect(res.json().success).toBe(false)
  })
})

describe('GET /connections/:id/tables/:table/rows', () => {
  it('mengembalikan baris dengan paginasi', async () => {
    const page1 = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?page=1&pageSize=2`,
      cookies,
    })
    expect(page1.statusCode).toBe(200)
    expect(page1.json().data.rows).toHaveLength(2)
    expect(page1.json().data.totalRows).toBe(3)
    expect(page1.json().meta).toMatchObject({ page: 1, pageSize: 2, total: 3 })

    const page2 = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?page=2&pageSize=2`,
      cookies,
    })
    expect(page2.statusCode).toBe(200)
    expect(page2.json().data.rows).toHaveLength(1)
  })

  it('mendukung pengurutan berdasarkan kolom valid', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?sortBy=id&sortDir=desc&pageSize=1`,
      cookies,
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.rows[0].id).toBe(3)
  })

  it('mendukung pencarian LIKE pada kolom teks', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?search=Reyhan`,
      cookies,
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.rows).toHaveLength(1)
    expect(res.json().data.sql).toContain('LIKE')
  })

  it('menolak kolom pengurutan yang tidak ada dan parameter tidak valid', async () => {
    const badSort = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?sortBy=__evil`,
      cookies,
    })
    expect(badSort.statusCode).toBe(400)
    expect(badSort.json().code).toBe('VALIDATION_ERROR')

    const badPageSize = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/tables/users/rows?pageSize=9999`,
      cookies,
    })
    expect(badPageSize.statusCode).toBe(400)
  })
})

describe('GET /connections/:id/databases/:database/metadata', () => {
  it('meringkas tabel & view sebuah database', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/databases/main/metadata`,
      cookies,
    })
    expect(res.statusCode).toBe(200)
    const data = res.json().data
    expect(data.database).toBe('main')
    expect(data.tables).toContain('users')
    expect(data.tableCount).toBeGreaterThanOrEqual(1)
    expect(typeof data.generatedAt).toBe('string')
  })
})

describe('GET /connections/:id/query/history', () => {
  it('mencatat eksekusi query lalu mengembalikan riwayat per koneksi', async () => {
    const exec = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/query`,
      cookies,
      headers,
      payload: { query: 'SELECT COUNT(*) AS total FROM users' },
    })
    expect(exec.statusCode).toBe(200)

    const history = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/query/history`,
      cookies,
    })
    expect(history.statusCode).toBe(200)
    const entries = history.json().data as Array<{ connectionId: string }>
    expect(entries.length).toBeGreaterThanOrEqual(1)
    expect(entries[0]?.connectionId).toBe(connectionId)
    expect(history.json().meta.total).toBeGreaterThanOrEqual(1)
  })

  it('menolak parameter limit tidak valid', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connectionId}/query/history?limit=0`,
      cookies,
    })
    expect(res.statusCode).toBe(400)
  })

  it('menerima pencatatan riwayat manual (POST) dan menolak koneksi tak dikenal', async () => {
    const created = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connectionId}/query/history`,
      cookies,
      headers,
      payload: { sqlText: 'SELECT 1', rowCount: 1 },
    })
    expect(created.statusCode).toBe(201)
    expect(created.json().data.sqlText).toBe('SELECT 1')

    const missing = await app.inject({
      method: 'POST',
      url: '/api/v1/connections/conn-hilang/query/history',
      cookies,
      headers,
      payload: { sqlText: 'SELECT 1' },
    })
    expect(missing.statusCode).toBe(404)
  })
})
