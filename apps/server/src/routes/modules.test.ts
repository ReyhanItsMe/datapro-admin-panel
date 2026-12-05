import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret, hashPassword } from '@datapro/security'
import { afterAll, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-modules-test-'))

const testConfig: RuntimeConfig = {
  server: { host: '127.0.0.1', port: 8080 },
  storage: { dir: tmpRoot },
  auth: {
    blowfishSecret: generateBlowfishSecret(),
    username: 'root',
    password: hashPassword('test-pass-123'),
    encryptedPassword: true,
    allowNoPassword: false,
    sessionTtlSeconds: 3600,
  },
}

afterAll(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true })
})

describe('Backend modules: backup, monitoring, db-users, plugins', () => {
  it('supports backup create/list/restore/delete, monitoring snapshot, db-users SQLite info, and plugins registry', async () => {
    const app = createServer({ getConfig: () => testConfig })
    await app.ready()

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: 'test-pass-123' },
    })
    expect(loginRes.statusCode).toBe(200)
    const sessionCookie = loginRes.cookies.find(
      (c) => c.name === 'datapro_session',
    )!.value
    const csrfCookie = loginRes.cookies.find(
      (c) => c.name === 'datapro_csrf',
    )!.value
    const headers = { 'x-csrf-token': csrfCookie }
    const cookies = {
      datapro_session: sessionCookie,
      datapro_csrf: csrfCookie,
    }

    // 1. Create sample SQLite file & connect
    const sqliteCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/fs/sqlite-create',
      cookies,
      headers,
      payload: {
        dir: tmpRoot,
        fileName: 'module-test.sqlite',
        withSampleData: true,
      },
    })
    expect(sqliteCreate.statusCode).toBe(201)
    const sqlitePath = sqliteCreate.json().data.filePath as string

    const connRes = await app.inject({
      method: 'POST',
      url: '/api/v1/connections',
      cookies,
      headers,
      payload: {
        name: 'Module SQLite',
        engine: 'sqlite',
        group: 'Local',
        database: 'main',
        filePath: sqlitePath,
      },
    })
    expect(connRes.statusCode).toBe(201)
    const connId = connRes.json().data.id as string

    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/connect`,
      cookies,
      headers,
    })

    // 2. Backup create -> list -> restore -> delete
    const bkpCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/backup',
      cookies,
      headers,
      payload: { connectionId: connId, database: 'main', scope: 'Full Database' },
    })
    expect(bkpCreate.statusCode).toBe(201)
    const bkpId = bkpCreate.json().data.id as string
    expect(bkpCreate.json().data.tablesCount).toBeGreaterThanOrEqual(1)

    const bkpList = await app.inject({
      method: 'GET',
      url: '/api/v1/backup',
      cookies,
    })
    expect(bkpList.statusCode).toBe(200)
    expect(bkpList.json().data).toHaveLength(1)

    const bkpRestore = await app.inject({
      method: 'POST',
      url: `/api/v1/backup/${bkpId}/restore`,
      cookies,
      headers,
    })
    expect(bkpRestore.statusCode).toBe(200)
    expect(bkpRestore.json().data.checksumVerified).toBe(true)

    const bkpDel = await app.inject({
      method: 'DELETE',
      url: `/api/v1/backup/${bkpId}`,
      cookies,
      headers,
    })
    expect(bkpDel.statusCode).toBe(200)

    // 2b. Backup schedule create -> list -> toggle -> run -> delete
    const schCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/backup/schedules',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        database: 'main',
        scope: 'Full Database',
        interval: 'daily',
      },
    })
    expect(schCreate.statusCode).toBe(201)
    const schId = schCreate.json().data.id as string

    const schList = await app.inject({
      method: 'GET',
      url: '/api/v1/backup/schedules',
      cookies,
    })
    expect(schList.statusCode).toBe(200)
    expect(schList.json().data).toHaveLength(1)

    const schToggle = await app.inject({
      method: 'PATCH',
      url: `/api/v1/backup/schedules/${schId}`,
      cookies,
      headers,
      payload: { enabled: false },
    })
    expect(schToggle.statusCode).toBe(200)
    expect(schToggle.json().data.enabled).toBe(false)

    const schRun = await app.inject({
      method: 'POST',
      url: `/api/v1/backup/schedules/${schId}/run`,
      cookies,
      headers,
    })
    expect(schRun.statusCode).toBe(201)
    const schRunBkpId = schRun.json().data.id as string
    await app.inject({
      method: 'DELETE',
      url: `/api/v1/backup/${schRunBkpId}`,
      cookies,
      headers,
    })

    const schDel = await app.inject({
      method: 'DELETE',
      url: `/api/v1/backup/schedules/${schId}`,
      cookies,
      headers,
    })
    expect(schDel.statusCode).toBe(200)

    // 2c. Collations inspect & update + query history persistence
    const collGet = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connId}/collations`,
      cookies,
    })
    expect(collGet.statusCode).toBe(200)
    expect(collGet.json().data.groups.length).toBeGreaterThanOrEqual(1)

    const collPut = await app.inject({
      method: 'PUT',
      url: `/api/v1/connections/${connId}/collation`,
      cookies,
      headers,
      payload: { collation: 'NOCASE' },
    })
    expect(collPut.statusCode).toBe(200)
    expect(collPut.json().data.collation).toBe('NOCASE')

    const qRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/query`,
      cookies,
      headers,
      payload: { query: 'SELECT 1 AS num;' },
    })
    expect(qRes.statusCode).toBe(200)

    const qHist = await app.inject({
      method: 'GET',
      url: '/api/v1/query-history',
      cookies,
    })
    expect(qHist.statusCode).toBe(200)
    expect(qHist.json().data.length).toBeGreaterThanOrEqual(1)

    const qHistClear = await app.inject({
      method: 'DELETE',
      url: '/api/v1/query-history',
      cookies,
      headers,
    })
    expect(qHistClear.statusCode).toBe(200)

    // 3. Monitoring snapshot + device/runtime/storage + clear logs
    const monRes = await app.inject({
      method: 'GET',
      url: '/api/v1/monitoring',
      cookies,
    })
    expect(monRes.statusCode).toBe(200)
    expect(monRes.json().data.connectedConnections).toBe(1)
    expect(monRes.json().data.sessions.length).toBeGreaterThanOrEqual(1)
    expect(typeof monRes.json().data.sampledAt).toBe('string')
    expect(typeof monRes.json().data.device.hostname).toBe('string')
    expect(typeof monRes.json().data.runtime.nodeVersion).toBe('string')
    expect(typeof monRes.json().data.storage.storageUsedBytes).toBe('number')

    const clearLogsRes = await app.inject({
      method: 'DELETE',
      url: '/api/v1/monitoring/logs',
      cookies,
      headers,
    })
    expect(clearLogsRes.statusCode).toBe(200)
    expect(clearLogsRes.json().data.cleared).toBe(true)

    // 4. DB Users (SQLite returns supported: false cleanly)
    const dbUsersRes = await app.inject({
      method: 'GET',
      url: `/api/v1/db-users?connectionId=${connId}`,
      cookies,
    })
    expect(dbUsersRes.statusCode).toBe(200)
    expect(dbUsersRes.json().data.supported).toBe(false)

    // 5. Plugins list -> toggle -> register custom -> delete custom
    const plugList = await app.inject({
      method: 'GET',
      url: '/api/v1/plugins',
      cookies,
    })
    expect(plugList.statusCode).toBe(200)
    expect(plugList.json().data.length).toBeGreaterThanOrEqual(4)

    const plugToggle = await app.inject({
      method: 'PATCH',
      url: '/api/v1/plugins/sql-formatter',
      cookies,
      headers,
      payload: { enabled: false },
    })
    expect(plugToggle.statusCode).toBe(200)
    expect(plugToggle.json().data.enabled).toBe(false)

    const plugReg = await app.inject({
      method: 'POST',
      url: '/api/v1/plugins',
      cookies,
      headers,
      payload: {
        id: 'my-custom-plugin',
        name: 'My Custom Plugin',
        version: '0.1.0',
        description: 'Testing custom plugin registration',
        permissions: ['metadata:read'],
      },
    })
    expect(plugReg.statusCode).toBe(201)

    const plugDel = await app.inject({
      method: 'DELETE',
      url: '/api/v1/plugins/my-custom-plugin',
      cookies,
      headers,
    })
    expect(plugDel.statusCode).toBe(200)

    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/disconnect`,
      cookies,
      headers,
    })
    await app.close()
  })
})
