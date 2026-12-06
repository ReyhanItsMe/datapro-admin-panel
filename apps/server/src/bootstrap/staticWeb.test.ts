import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Fastify from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'
import { registerStaticWeb } from './staticWeb.js'

const tempDirs: string[] = []

function createDist() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-web-'))
  tempDirs.push(dir)
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><div id="root">DataPro</div>')
  fs.mkdirSync(path.join(dir, 'assets'))
  fs.writeFileSync(path.join(dir, 'assets', 'index-abc123.js'), 'console.log("hi")')
  fs.writeFileSync(path.join(dir, 'favicon.svg'), '<svg></svg>')
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('registerStaticWeb', () => {
  it('tidak aktif bila hasil build belum ada', async () => {
    const app = Fastify()
    const result = registerStaticWeb(app, { distDir: path.join(os.tmpdir(), 'tidak-ada-dist') })
    expect(result.enabled).toBe(false)
    await app.close()
  })

  it('menyajikan index.html dengan tipe konten dan cache yang tepat', async () => {
    const app = Fastify()
    expect(registerStaticWeb(app, { distDir: createDist() }).enabled).toBe(true)

    const response = await app.inject({ method: 'GET', url: '/' })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/html')
    expect(response.headers['cache-control']).toBe('no-cache')
    expect(response.body).toContain('DataPro')

    await app.close()
  })

  it('aset ber-hash memakai cache immutable', async () => {
    const app = Fastify()
    registerStaticWeb(app, { distDir: createDist() })

    const response = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/javascript')
    expect(response.headers['cache-control']).toContain('immutable')

    await app.close()
  })

  it('rute klien tanpa berkas jatuh ke index.html (SPA fallback)', async () => {
    const app = Fastify()
    registerStaticWeb(app, { distDir: createDist() })

    const response = await app.inject({ method: 'GET', url: '/connections' })
    expect(response.statusCode).toBe(200)
    expect(response.body).toContain('DataPro')

    await app.close()
  })

  it('tidak membocorkan berkas di luar folder build', async () => {
    const dist = createDist()
    const app = Fastify()
    registerStaticWeb(app, { distDir: dist })

    for (const url of ['/../package.json', '/..%2f..%2fetc%2fpasswd', '/%2e%2e/%2e%2e/package.json']) {
      const response = await app.inject({ method: 'GET', url })
      expect(response.body, url).not.toContain('"name": "datapro-admin-panel"')
      expect(response.body, url).toContain('DataPro')
    }

    await app.close()
  })

  it('API dan WebSocket tidak ditelan fallback SPA', async () => {
    const app = Fastify()
    registerStaticWeb(app, { distDir: createDist() })

    const api = await app.inject({ method: 'GET', url: '/api/v1/tidak-ada' })
    expect(api.statusCode).toBe(404)
    expect(api.json()).toMatchObject({ success: false, code: 'NOT_FOUND' })

    await app.close()
  })

  it('aset yang benar-benar ada disajikan apa adanya', async () => {
    const app = Fastify()
    registerStaticWeb(app, { distDir: createDist() })

    const response = await app.inject({ method: 'GET', url: '/favicon.svg' })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe('image/svg+xml')

    await app.close()
  })
})
