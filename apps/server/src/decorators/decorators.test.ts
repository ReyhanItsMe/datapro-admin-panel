import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateBlowfishSecret } from '@datapro/security'
import Fastify from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'
import { createServer } from '../bootstrap/app.js'
import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import { registerReplyEnvelopeDecorator } from './replyEnvelopeDecorator.js'
import { registerRequestAuthDecorator } from './requestAuthDecorator.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
  }
})

function makeConfig(): RuntimeConfig {
  const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-dec-test-'))
  tempDirs.push(storageDir)
  return {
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
}

describe('requestAuthDecorator', () => {
  it('mengisi request.authContext dengan null untuk request tanpa sesi', async () => {
    const config = makeConfig()
    const app = Fastify()
    registerRequestAuthDecorator(app, () => config)
    app.get('/probe', async (request) => ({
      hasContext: request.authContext !== null,
      keys: Object.keys(request.authContext ?? {}),
    }))

    const res = await app.inject({ method: 'GET', url: '/probe' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ hasContext: false, keys: [] })
    await app.close()
  })

  it('mengisi request.authContext dari cookie sesi yang valid', async () => {
    const config = makeConfig()
    const app = createServer({ getConfig: () => config })
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { username: 'root', password: '' },
    })
    expect(login.statusCode).toBe(200)

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      cookies: { datapro_session: login.cookies[0]?.value ?? '' },
    })
    expect(me.statusCode).toBe(200)
    expect(me.json().data.authenticated).toBe(true)
    await app.close()
  })
})

describe('replyEnvelopeDecorator', () => {
  it('mengirim envelope sukses dengan meta, X-Request-Id, dan X-Response-Time', async () => {
    const app = Fastify()
    registerReplyEnvelopeDecorator(app)
    app.get('/ok', async (_request, reply) =>
      reply.ok({ rows: [1, 2] }, { total: 2, page: 1, pageSize: 2 }),
    )

    const res = await app.inject({ method: 'GET', url: '/ok' })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      success: true,
      data: { rows: [1, 2] },
      meta: { total: 2, page: 1, pageSize: 2 },
    })
    expect(res.headers['x-request-id']).toBeTruthy()
    expect(res.headers['x-response-time']).toMatch(/ms$/)
    await app.close()
  })

  it('mengirim envelope gagal memakai normalizer error', async () => {
    const app = Fastify()
    registerReplyEnvelopeDecorator(app)
    app.get('/fail', async (_request, reply) =>
      reply.fail(AppError.notFound('Data tidak ditemukan.')),
    )

    const res = await app.inject({ method: 'GET', url: '/fail' })
    expect(res.statusCode).toBe(404)
    const body = res.json()
    expect(body.success).toBe(false)
    expect(body.code).toBe('NOT_FOUND')
    expect(body.message).toBe('Data tidak ditemukan.')
    expect(body.requestId).toBeTruthy()
    await app.close()
  })

  it('memasang header observability pada seluruh respons server', async () => {
    const app = createServer({ getConfig: () => makeConfig() })
    const res = await app.inject({ method: 'GET', url: '/api/v1/system/health' })
    expect(res.statusCode).toBe(200)
    expect(res.headers['x-request-id']).toBeTruthy()
    expect(res.headers['x-response-time']).toMatch(/ms$/)
    await app.close()
  })
})
