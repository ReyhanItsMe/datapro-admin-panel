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
  storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-sq-test-'))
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
    payload: { dir: storageDir, fileName: 'saved-query', withSampleData: true },
  })
  const conn = await app.inject({
    method: 'POST',
    url: '/api/v1/connections',
    cookies,
    headers,
    payload: {
      name: 'Saved Query SQLite',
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

describe('saved queries CRUD', () => {
  let savedId = ''

  it('mulai dari daftar kosong', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/saved-queries',
      cookies,
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data).toEqual([])
  })

  it('membuat query tersimpan beserta tag', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/saved-queries',
      cookies,
      headers,
      payload: {
        name: 'Semua user',
        sqlText: 'SELECT id, full_name FROM users ORDER BY id',
        connectionId,
        database: 'main',
        tags: ['laporan', 'harian'],
      },
    })
    expect(res.statusCode).toBe(201)
    const data = res.json().data
    expect(data.id).toMatch(/^sq-/)
    expect(data.tags).toEqual(['laporan', 'harian'])
    savedId = data.id
  })

  it('menolak payload tidak valid', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/saved-queries',
      cookies,
      headers,
      payload: { name: '', sqlText: '' },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('VALIDATION_ERROR')
  })

  it('menyaring daftar berdasarkan koneksi, tag, dan kata kunci', async () => {
    const byConnection = await app.inject({
      method: 'GET',
      url: `/api/v1/saved-queries?connectionId=${connectionId}`,
      cookies,
    })
    expect(byConnection.json().data).toHaveLength(1)

    const byTag = await app.inject({
      method: 'GET',
      url: '/api/v1/saved-queries?tag=laporan',
      cookies,
    })
    expect(byTag.json().data).toHaveLength(1)

    const noMatch = await app.inject({
      method: 'GET',
      url: '/api/v1/saved-queries?tag=tidak-ada',
      cookies,
    })
    expect(noMatch.json().data).toHaveLength(0)

    const bySearch = await app.inject({
      method: 'GET',
      url: '/api/v1/saved-queries?search=full_name',
      cookies,
    })
    expect(bySearch.json().data).toHaveLength(1)
  })

  it('memperbarui nama dan tag query', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/saved-queries/${savedId}`,
      cookies,
      headers,
      payload: { name: 'Semua user (revisi)', tags: ['laporan'] },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.name).toBe('Semua user (revisi)')
    expect(res.json().data.tags).toEqual(['laporan'])
  })

  it('mengembalikan 404 saat memperbarui id yang tidak ada', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/saved-queries/sq-tidak-ada',
      cookies,
      headers,
      payload: { name: 'X' },
    })
    expect(res.statusCode).toBe(404)
  })

  it('menjalankan query tersimpan pada koneksi terkait', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/saved-queries/${savedId}/run`,
      cookies,
      headers,
      payload: { limit: 10 },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.savedQueryId).toBe(savedId)
    expect(res.json().data.rows.length).toBe(3)
  })

  it('menolak eksekusi query tanpa koneksi', async () => {
    const orphan = await app.inject({
      method: 'POST',
      url: '/api/v1/saved-queries',
      cookies,
      headers,
      payload: { name: 'Tanpa koneksi', sqlText: 'SELECT 1' },
    })
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/saved-queries/${orphan.json().data.id}/run`,
      cookies,
      headers,
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('VALIDATION_ERROR')
  })

  it('mengembalikan 404 saat menjalankan id yang tidak ada', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/saved-queries/sq-hilang/run',
      cookies,
      headers,
    })
    expect(res.statusCode).toBe(404)
  })

  it('menghapus query tersimpan dan menolak penghapusan berulang', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/saved-queries/${savedId}`,
      cookies,
      headers,
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().data.deleted).toBe(true)

    const again = await app.inject({
      method: 'DELETE',
      url: `/api/v1/saved-queries/${savedId}`,
      cookies,
      headers,
    })
    expect(again.statusCode).toBe(404)
  })
})
