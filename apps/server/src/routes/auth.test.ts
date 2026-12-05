import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret, hashPassword } from '@datapro/security'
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

function makeConfig(
  overrides: Partial<RuntimeConfig['auth']> = {},
): RuntimeConfig {
  const tempStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-test-'))
  tempDirs.push(tempStorage)
  return {
    auth: {
      blowfishSecret: generateBlowfishSecret(),
      username: 'root',
      password: '',
      encryptedPassword: false,
      allowNoPassword: true,
      sessionTtlSeconds: 3600,
      ...overrides,
    },
    server: {
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      dir: tempStorage,
    },
  }
}

describe('Auth routes (/api/v1/auth/*)', () => {
  it('allows login as root without password when allowNoPassword is true', async () => {
    const config = makeConfig()
    const app = createServer({ getConfig: () => config })

    const unauthInfo = await app.inject({
      method: 'GET',
      url: '/api/v1/system/info',
    })
    expect(unauthInfo.statusCode).toBe(401)

    const meBefore = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
    })
    expect(meBefore.statusCode).toBe(200)
    expect(meBefore.json().data.authenticated).toBe(false)
    expect(meBefore.json().data.authPolicy.allowNoPassword).toBe(true)

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: '' },
    })
    expect(loginRes.statusCode).toBe(200)
    expect(loginRes.json().data.authenticated).toBe(true)
    expect(loginRes.json().data.username).toBe('root')

    const sessionCookie = loginRes.cookies.find(
      (c) => c.name === 'datapro_session',
    )
    expect(sessionCookie?.value).toBeTruthy()

    const infoRes = await app.inject({
      method: 'GET',
      url: '/api/v1/system/info',
      cookies: {
        datapro_session: sessionCookie!.value,
      },
    })
    expect(infoRes.statusCode).toBe(200)
    expect(infoRes.json().data.name).toBe('DataPro Admin Panel')

    await app.close()
  })

  it('requires password and rejects wrong password when allowNoPassword is false (plain mode)', async () => {
    const config = makeConfig({
      allowNoPassword: false,
      encryptedPassword: false,
      password: 'lab-password',
    })
    const app = createServer({
      getConfig: () => config,
    })

    const emptyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: '' },
    })
    expect(emptyRes.statusCode).toBe(400)
    expect(emptyRes.json().code).toBe('PASSWORD_REQUIRED')

    const wrongRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: 'wrong' },
    })
    expect(wrongRes.statusCode).toBe(401)

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: 'lab-password' },
    })
    expect(okRes.statusCode).toBe(200)
    expect(okRes.json().data.authenticated).toBe(true)

    await app.close()
  })

  it('verifies scrypt hashed password when encryptedPassword is true', async () => {
    const hashed = hashPassword('super-secret-lab')
    const config = makeConfig({
      allowNoPassword: false,
      encryptedPassword: true,
      password: hashed,
    })
    const app = createServer({
      getConfig: () => config,
    })

    const wrongRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: hashed }, // passing hash directly must fail
    })
    expect(wrongRes.statusCode).toBe(401)

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: 'super-secret-lab' },
    })
    expect(okRes.statusCode).toBe(200)
    expect(okRes.json().data.authenticated).toBe(true)

    await app.close()
  })

  it('rejects server startup when blowfishSecret is shorter than 64 characters', () => {
    const badConfig = makeConfig({ blowfishSecret: 'too-short' })
    expect(() =>
      createServer({
        getConfig: () => badConfig,
      }),
    ).toThrow()
  })

  it('persists displayName & runtime settings via /api/v1/settings and reflects in /auth/me', async () => {
    const config = makeConfig()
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

    const updateRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/settings',
      cookies: {
        datapro_session: sessionCookie,
        datapro_csrf: csrfCookie,
      },
      headers: {
        'x-csrf-token': csrfCookie,
      },
      payload: {
        displayName: 'Reyhan',
        workspaceTitle: 'Lab RPL Sekolah',
        defaultPageSize: 100,
        compactMode: true,
      },
    })
    expect(updateRes.statusCode).toBe(200)
    expect(updateRes.json().data.displayName).toBe('Reyhan')
    expect(updateRes.json().data.defaultPageSize).toBe(100)

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      cookies: {
        datapro_session: sessionCookie,
      },
    })
    expect(meRes.statusCode).toBe(200)
    expect(meRes.json().data.displayName).toBe('Reyhan')

    await app.close()
  })
})
