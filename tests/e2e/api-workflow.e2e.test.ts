import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret } from '@datapro/security'
import { afterAll, describe, expect, it } from 'vitest'
import { createServer } from '../../apps/server/src/bootstrap/app.js'
import type { RuntimeConfig } from '../../apps/server/src/config/authConfig.js'
import { queryCancellationService } from '../../apps/server/src/services/queryCancellationService.js'

describe('E2E API workflow: Query Cancel, Server Import/Export, WebSocket Monitoring', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-e2e-'))
  const config: RuntimeConfig = {
    server: { host: '127.0.0.1', port: 8080 },
    storage: { dir: path.join(tempDir, 'storage') },
    auth: {
      blowfishSecret: generateBlowfishSecret(),
      username: 'root',
      password: '',
      encryptedPassword: false,
      allowNoPassword: true,
      sessionTtlSeconds: 3600,
    },
  }

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('runs server-side export/import, query cancel, and websocket monitoring stream', async () => {
    const app = createServer({ getConfig: () => config })
    await app.ready()

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: '' },
    })
    expect(loginRes.statusCode).toBe(200)
    const cookies: Record<string, string> = {}
    for (const c of loginRes.cookies) {
      cookies[c.name] = c.value
    }
    const headers = { 'x-csrf-token': cookies.datapro_csrf }

    // Create & connect SQLite file
    const sqliteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/fs/sqlite-create',
      cookies,
      headers,
      payload: { dir: tempDir, fileName: 'e2e.sqlite', withSampleData: true },
    })
    expect(sqliteRes.statusCode).toBe(201)

    const connRes = await app.inject({
      method: 'POST',
      url: '/api/v1/connections',
      cookies,
      headers,
      payload: {
        name: 'E2E SQLite',
        engine: 'sqlite',
        group: 'Local',
        database: 'main',
        filePath: sqliteRes.json().data.filePath,
      },
    })
    const connId = connRes.json().data.id as string

    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/connect`,
      cookies,
      headers,
    })

    // 1. Server-side export (CSV & JSON & XML)
    const csvExport = await app.inject({
      method: 'POST',
      url: '/api/v1/export',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        tables: ['users'],
        format: 'csv',
        includeSchema: false,
      },
    })
    expect(csvExport.statusCode).toBe(200)
    expect(csvExport.body).toContain('# Table: users')

    const xmlExport = await app.inject({
      method: 'POST',
      url: '/api/v1/export',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        tables: ['users'],
        format: 'xml',
      },
    })
    expect(xmlExport.statusCode).toBe(200)
    expect(xmlExport.body).toContain('<table name="users">')

    // 2. Server-side import (JSON)
    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/query`,
      cookies,
      headers,
      payload: {
        query:
          'CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT NOT NULL);',
      },
    })

    const jsonImport = await app.inject({
      method: 'POST',
      url: '/api/v1/import',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        format: 'json',
        tableName: 'items',
        content: JSON.stringify([
          { id: 1, label: 'Alpha' },
          { id: 2, label: 'Beta' },
        ]),
      },
    })
    expect(jsonImport.statusCode).toBe(200)
    expect(jsonImport.json().data.importedRows).toBe(2)

    // 3. Query timeout & cancellation endpoint
    const longTask = queryCancellationService.runWithTimeoutAndCancel(
      'q-cancel-1',
      connId,
      10_000,
      () => new Promise((resolve) => setTimeout(resolve, 5000)),
    )
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/query/cancel`,
      cookies,
      headers,
      payload: { queryId: 'q-cancel-1' },
    })
    expect(cancelRes.statusCode).toBe(200)
    expect(cancelRes.json().data.cancelled).toBe(true)
    await expect(longTask).rejects.toThrow(/dibatalkan/i)

    // 4. WebSocket monitoring snapshot check via injectWS
    const ws = await app.injectWS('/ws/monitoring?intervalMs=1000', {
      headers: {
        cookie: Object.entries(cookies)
          .map(([k, v]) => `${k}=${v}`)
          .join('; '),
      },
    })
    const firstMsg = await new Promise<string>((resolve) => {
      ws.on('message', (data) => resolve(String(data)))
    })
    const parsedWs = JSON.parse(firstMsg) as {
      type: string
      data: { connectedConnections: number }
    }
    expect(parsedWs.type).toBe('snapshot')
    expect(parsedWs.data.connectedConnections).toBe(1)
    ws.terminate()

    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/disconnect`,
      cookies,
      headers,
    })
    await app.close()
  })
})
