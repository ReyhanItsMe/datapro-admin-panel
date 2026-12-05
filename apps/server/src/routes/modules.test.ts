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

    // 2. Backup capabilities -> create -> list -> restore -> delete
    const capRes = await app.inject({
      method: 'GET',
      url: '/api/v1/backup/capabilities',
      cookies,
    })
    expect(capRes.statusCode).toBe(200)
    expect(typeof capRes.json().data.mysqldump).toBe('boolean')
    expect(typeof capRes.json().data.pg_dump).toBe('boolean')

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

    // 2d. Routines/triggers inspect & guarded create/drop database on SQLite
    const routinesRes = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connId}/routines`,
      cookies,
    })
    expect(routinesRes.statusCode).toBe(200)
    expect(routinesRes.json().data.supported).toBe(true)
    expect(Array.isArray(routinesRes.json().data.triggers)).toBe(true)

    const createDbRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/databases`,
      cookies,
      headers,
      payload: { name: 'new_test_db' },
    })
    expect(createDbRes.statusCode).toBe(400)

    const dropSysDbRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/connections/${connId}/databases/mysql`,
      cookies,
      headers,
    })
    expect(dropSysDbRes.statusCode).toBe(400)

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

    // 4. DB Users (SQLite returns supported: false cleanly & rejects privilege updates)
    const dbUsersRes = await app.inject({
      method: 'GET',
      url: `/api/v1/db-users?connectionId=${connId}`,
      cookies,
    })
    expect(dbUsersRes.statusCode).toBe(200)
    expect(dbUsersRes.json().data.supported).toBe(false)

    const privRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/db-users/privileges',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        username: 'demo',
        role: 'read',
      },
    })
    expect(privRes.statusCode).toBe(400)

    // 5. Plugins list (includes disk official plugin) -> toggle -> register custom -> delete custom
    const plugList = await app.inject({
      method: 'GET',
      url: '/api/v1/plugins',
      cookies,
    })
    expect(plugList.statusCode).toBe(200)
    expect(plugList.json().data.length).toBeGreaterThanOrEqual(6)
    const officialPlugin = plugList
      .json()
      .data.find((p: { id: string }) => p.id === 'erd-pro-exporter')
    expect(officialPlugin?.source).toBe('official')
    expect(officialPlugin?.pluginDir).toBe('plugins/official/erd-pro-exporter')
    const musicPlugin = plugList
      .json()
      .data.find((p: { id: string }) => p.id === 'music-player')
    expect(musicPlugin?.source).toBe('official')
    expect(musicPlugin?.pluginDir).toBe('plugins/official/music-player')
    expect(musicPlugin?.widget).toBe('floating-music-player')

    // 5b. Music Player MP3 upload (including commas, apostrophes, parentheses) -> list -> range stream -> delete
    const sampleTrackName =
      "Bleachers - Merry Christmas, Please Don't Call (Official Music Video).mp3"
    const fakeMp3Bytes = Buffer.from(
      'ID3\x03\x00\x00\x00\x00\x00\x00HelloMP3AudioPayload',
    )
    const uploadMp3Res = await app.inject({
      method: 'POST',
      url: '/api/v1/plugins/music-player/tracks',
      cookies,
      headers,
      payload: {
        filename: sampleTrackName,
        contentBase64: fakeMp3Bytes.toString('base64'),
      },
    })
    expect(uploadMp3Res.statusCode).toBe(201)

    const badExtRes = await app.inject({
      method: 'POST',
      url: '/api/v1/plugins/music-player/tracks',
      cookies,
      headers,
      payload: {
        filename: 'not-audio.txt',
        contentBase64: Buffer.from('hello').toString('base64'),
      },
    })
    expect(badExtRes.statusCode).toBe(400)

    const trackListRes = await app.inject({
      method: 'GET',
      url: '/api/v1/plugins/music-player/tracks',
      cookies,
    })
    expect(trackListRes.statusCode).toBe(200)
    const listedSample = trackListRes
      .json()
      .data.tracks.find(
        (t: { filename: string }) => t.filename === sampleTrackName,
      )
    expect(listedSample).toBeDefined()

    const rangeStreamRes = await app.inject({
      method: 'GET',
      url: listedSample.streamUrl,
      cookies,
      headers: {
        range: 'bytes=0-4',
      },
    })
    expect(rangeStreamRes.statusCode).toBe(206)
    expect(rangeStreamRes.headers['content-range']).toBe(
      `bytes 0-4/${fakeMp3Bytes.length}`,
    )
    expect(rangeStreamRes.rawPayload.length).toBe(5)

    const delMp3Res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/plugins/music-player/tracks/${encodeURIComponent(sampleTrackName)}`,
      cookies,
      headers,
    })
    expect(delMp3Res.statusCode).toBe(200)

    // 5c. Server-side Excel (.xlsx) export -> preview -> import
    await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/query`,
      cookies,
      headers,
      payload: {
        query:
          "CREATE TABLE IF NOT EXISTS xlsx_items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT); CREATE TABLE IF NOT EXISTS xlsx_items_copy (id INTEGER, title TEXT); INSERT INTO xlsx_items (title) VALUES ('Hello Excel');",
      },
    })

    const xlsxExportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/export',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        tables: ['xlsx_items'],
        format: 'xlsx',
      },
    })
    expect(xlsxExportRes.statusCode).toBe(200)
    expect(xlsxExportRes.headers['content-type']).toContain(
      'spreadsheetml.sheet',
    )
    const xlsxBase64 = xlsxExportRes.rawPayload.toString('base64')

    const xlsxPreviewRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/preview',
      cookies,
      headers,
      payload: {
        format: 'xlsx',
        contentBase64: xlsxBase64,
      },
    })
    expect(xlsxPreviewRes.statusCode).toBe(200)
    expect(xlsxPreviewRes.json().data.rowCount).toBe(1)
    expect(xlsxPreviewRes.json().data.sheets).toContain('xlsx_items')

    const xlsxImportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import',
      cookies,
      headers,
      payload: {
        connectionId: connId,
        format: 'xlsx',
        tableName: 'xlsx_items_copy',
        contentBase64: xlsxBase64,
      },
    })
    expect(xlsxImportRes.statusCode).toBe(200)
    expect(xlsxImportRes.json().data.importedRows).toBe(1)

    // 6. Connection profile with SSH Tunnel + Custom SSL stores sanitized flags (no plaintext secrets)
    const sshConnRes = await app.inject({
      method: 'POST',
      url: '/api/v1/connections',
      cookies,
      headers,
      payload: {
        name: 'Bastion PG',
        engine: 'postgresql',
        group: 'Production',
        host: '10.0.1.5',
        port: 5432,
        database: 'app_prod',
        username: 'postgres',
        password: 'db-secret-password',
        ssl: true,
        sslCa: '-----BEGIN CERTIFICATE-----\nDEMO\n-----END CERTIFICATE-----',
        sslKey: '-----BEGIN PRIVATE KEY-----\nDEMOKEY\n-----END PRIVATE KEY-----',
        sslRejectUnauthorized: false,
        sshEnabled: true,
        sshHost: 'bastion.example.com',
        sshPort: 2222,
        sshUsername: 'deploy',
        sshAuthMethod: 'password',
        sshPassword: 'ssh-secret-password',
      },
    })
    expect(sshConnRes.statusCode).toBe(201)
    const sshConnData = sshConnRes.json().data
    expect(sshConnData.sshEnabled).toBe(true)
    expect(sshConnData.sshHost).toBe('bastion.example.com')
    expect(sshConnData.sshPort).toBe(2222)
    expect(sshConnData.hasSshSecret).toBe(true)
    expect(sshConnData.hasCustomSsl).toBe(true)
    expect(sshConnData.sslRejectUnauthorized).toBe(false)
    expect(sshConnData.sshPassword).toBeUndefined()
    expect(sshConnData.sslKey).toBeUndefined()

    await app.inject({
      method: 'DELETE',
      url: `/api/v1/connections/${sshConnData.id}`,
      cookies,
      headers,
    })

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
