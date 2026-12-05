import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret } from '@datapro/security'
import { afterEach, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

function makeConfig(): { config: RuntimeConfig; storageDir: string } {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-conn-test-'))
  tempDirs.push(storageDir)
  return {
    storageDir,
    config: {
      auth: {
        blowfishSecret: generateBlowfishSecret(),
        username: 'root',
        password: '',
        encryptedPassword: false,
        allowNoPassword: true,
        sessionTtlSeconds: 3600,
      },
      server: {
        host: '127.0.0.1',
        port: 8080,
      },
      storage: {
        dir: storageDir,
      },
    },
  }
}

describe('SQLite adapter, filesystem browser & connection routes', () => {
  it('creates sqlite file, browses directory, tests, connects, inspects metadata, and queries', async () => {
    const { config, storageDir } = makeConfig()
    const app = createServer({ getConfig: () => config })

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: '' },
    })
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

    // 1. Create sample SQLite file
    const createFileRes = await app.inject({
      method: 'POST',
      url: '/api/v1/fs/sqlite-create',
      cookies,
      headers,
      payload: {
        dir: storageDir,
        fileName: 'lab-demo',
        withSampleData: true,
      },
    })
    expect(createFileRes.statusCode).toBe(201)
    const createdFilePath = createFileRes.json().data.filePath as string
    expect(createdFilePath.endsWith('lab-demo.sqlite')).toBe(true)

    // 2. Browse directory
    const browseRes = await app.inject({
      method: 'GET',
      url: `/api/v1/fs/browse?dir=${encodeURIComponent(storageDir)}`,
      cookies,
    })
    expect(browseRes.statusCode).toBe(200)
    const entries = browseRes.json().data.entries as Array<{
      name: string
      isSqlite: boolean
    }>
    expect(entries.some((e) => e.name === 'lab-demo.sqlite' && e.isSqlite)).toBe(
      true,
    )

    // 3. Create SQLite connection profile
    const createConnRes = await app.inject({
      method: 'POST',
      url: '/api/v1/connections',
      cookies,
      headers,
      payload: {
        name: 'Lab Demo SQLite',
        engine: 'sqlite',
        group: 'Local',
        database: 'main',
        filePath: createdFilePath,
        ssl: false,
      },
    })
    expect(createConnRes.statusCode).toBe(201)
    const connId = createConnRes.json().data.id as string

    // 4. Test connection
    const testRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/test`,
      cookies,
      headers,
    })
    expect(testRes.statusCode).toBe(200)
    expect(testRes.json().data.ok).toBe(true)
    expect(testRes.json().data.serverVersion).toContain('SQLite')

    // 5. Connect
    const connectRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/connect`,
      cookies,
      headers,
    })
    expect(connectRes.statusCode).toBe(200)
    expect(connectRes.json().data.status).toBe('connected')

    // 6. List tables & get table metadata
    const tablesRes = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connId}/tables`,
      cookies,
    })
    expect(tablesRes.statusCode).toBe(200)
    expect(
      (tablesRes.json().data as Array<{ name: string }>).map((t) => t.name),
    ).toContain('users')

    const metaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/connections/${connId}/tables/users`,
      cookies,
    })
    expect(metaRes.statusCode).toBe(200)
    expect(metaRes.json().data.rowCount).toBe(3)

    // 7. Execute query
    const queryRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/query`,
      cookies,
      headers,
      payload: {
        query: 'SELECT full_name FROM users ORDER BY id ASC',
      },
    })
    expect(queryRes.statusCode).toBe(200)
    expect(queryRes.json().data.rows[0].full_name).toBe('Reyhan Pratama')

    // 8. Disconnect & delete
    const disconnectRes = await app.inject({
      method: 'POST',
      url: `/api/v1/connections/${connId}/disconnect`,
      cookies,
      headers,
    })
    expect(disconnectRes.statusCode).toBe(200)
    expect(disconnectRes.json().data.status).toBe('disconnected')

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/connections/${connId}`,
      cookies,
      headers,
    })
    expect(deleteRes.statusCode).toBe(200)

    await app.close()
  })
})
