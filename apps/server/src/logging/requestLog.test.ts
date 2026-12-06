import { describe, expect, it } from 'vitest'
import {
  describeRequest,
  isStaticAsset,
  resolveRequestLevel,
  stripQuery,
} from './requestLog.js'

describe('stripQuery', () => {
  it('membuang query string dan fragmen', () => {
    expect(stripQuery('/api/v1/connections?token=abc&x=1')).toBe('/api/v1/connections')
    expect(stripQuery('/docs#bagian')).toBe('/docs')
    expect(stripQuery('/api/v1/connections')).toBe('/api/v1/connections')
  })
})

describe('isStaticAsset', () => {
  it('mengenali folder aset dan ekstensi berkas statis', () => {
    expect(isStaticAsset('/assets/index-B3jUKmgh.js')).toBe(true)
    expect(isStaticAsset('/images/datapro-icon.webp')).toBe(true)
    expect(isStaticAsset('/fonts/inter-latin.woff2')).toBe(true)
    expect(isStaticAsset('/favicon.ico')).toBe(true)
    expect(isStaticAsset('/assets/app.css?v=2')).toBe(true)
  })

  it('tidak menganggap endpoint API sebagai aset', () => {
    expect(isStaticAsset('/')).toBe(false)
    expect(isStaticAsset('/login')).toBe(false)
    expect(isStaticAsset('/api/v1/connections')).toBe(false)
    expect(isStaticAsset('/api/v1/plugins/ui')).toBe(false)
  })
})

describe('resolveRequestLevel', () => {
  it('error selalu tampil, termasuk untuk aset statis', () => {
    expect(resolveRequestLevel(500, '/api/v1/connections')).toBe('error')
    expect(resolveRequestLevel(503, '/assets/app.js')).toBe('error')
  })

  it('aset statis yang sukses turun ke debug', () => {
    expect(resolveRequestLevel(200, '/assets/index.js')).toBe('debug')
    expect(resolveRequestLevel(304, '/images/logo.webp')).toBe('debug')
  })

  it('aset statis yang 4xx tetap terlihat', () => {
    expect(resolveRequestLevel(404, '/assets/hilang.js')).toBe('info')
  })

  it('request aplikasi memakai info', () => {
    expect(resolveRequestLevel(200, '/api/v1/connections')).toBe('info')
    expect(resolveRequestLevel(401, '/api/v1/auth/me')).toBe('info')
  })
})

describe('describeRequest', () => {
  it('menormalkan method dan membuang query string', () => {
    const entry = describeRequest({
      method: 'get',
      url: '/api/v1/connections?password=rahasia',
      status: 200,
      durationMs: 12.6,
    })
    expect(entry.fields).toEqual({ method: 'GET', path: '/api/v1/connections', status: 200, ms: 13 })
    expect(JSON.stringify(entry)).not.toContain('rahasia')
  })

  it('menandai aset statis sebagai quiet', () => {
    expect(describeRequest({ method: 'GET', url: '/assets/x.js', status: 200, durationMs: 1 }).quiet).toBe(true)
  })

  it('tidak pernah menghasilkan durasi negatif', () => {
    expect(describeRequest({ method: 'GET', url: '/', status: 200, durationMs: -5 }).fields.ms).toBe(0)
  })
})
