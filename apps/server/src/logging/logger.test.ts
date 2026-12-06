import { Writable } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { formatBanner, resolveDisplayUrl } from './banner.js'
import { createLogger, createPrettyDestination, resolveColor, resolveLogFormat } from './logger.js'

function memoryStream(): { stream: Writable; read: () => string[] } {
  const lines: string[] = []
  let pending = ''
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      pending += chunk.toString()
      const parts = pending.split('\n')
      pending = parts.pop() ?? ''
      lines.push(...parts)
      callback()
    },
  })
  return { stream, read: () => lines.slice() }
}

describe('resolveLogFormat', () => {
  it('terminal → pretty, pipe/file → json', () => {
    expect(resolveLogFormat({}, true)).toBe('pretty')
    expect(resolveLogFormat({}, false)).toBe('json')
  })

  it('LOG_FORMAT eksplisit menang, termasuk nilainya salah', () => {
    expect(resolveLogFormat({ LOG_FORMAT: 'json' }, true)).toBe('json')
    expect(resolveLogFormat({ LOG_FORMAT: 'PRETTY' }, false)).toBe('pretty')
    expect(resolveLogFormat({ LOG_FORMAT: 'ngawur' }, true)).toBe('pretty')
  })
})

describe('resolveColor', () => {
  it('hanya untuk terminal', () => {
    expect(resolveColor({}, true)).toBe(true)
    expect(resolveColor({}, false)).toBe(false)
  })

  it('menghormati NO_COLOR, FORCE_COLOR, dan TERM=dumb', () => {
    expect(resolveColor({ NO_COLOR: '1' }, true)).toBe(false)
    expect(resolveColor({ FORCE_COLOR: '1' }, false)).toBe(true)
    expect(resolveColor({ TERM: 'dumb' }, true)).toBe(false)
  })
})

describe('createPrettyDestination', () => {
  it('mengubah JSON menjadi baris rapi', () => {
    const output: string[] = []
    const destination = createPrettyDestination({ write: (chunk) => output.push(chunk) })
    const time = new Date(2026, 11, 6, 8, 12, 35).getTime()

    destination.write(`${JSON.stringify({ level: 30, time, msg: 'halo' })}\n`)
    destination.end()

    expect(output).toEqual(['08:12:35  INFO   halo\n'])
  })

  it('menggabungkan potongan baris yang terbelah di tengah JSON', () => {
    const output: string[] = []
    const destination = createPrettyDestination({ write: (chunk) => output.push(chunk) })
    const payload = JSON.stringify({ level: 40, time: 0, msg: 'peringatan' })

    destination.write(payload.slice(0, 10))
    destination.write(payload.slice(10) + '\n')
    destination.end()

    expect(output.join('')).toContain('peringatan')
  })

  it('menangani beberapa baris dalam satu potongan dan melewati baris kosong', () => {
    const output: string[] = []
    const destination = createPrettyDestination({ write: (chunk) => output.push(chunk) })
    const line = (msg: string) => JSON.stringify({ level: 30, time: 0, msg })

    destination.write(`${line('satu')}\n\n${line('dua')}\n`)
    destination.end()

    expect(output).toHaveLength(2)
    expect(output.join('')).toContain('satu')
    expect(output.join('')).toContain('dua')
  })

  it('menyembunyikan pesan "Server listening" sesuai opsi', () => {
    const output: string[] = []
    const destination = createPrettyDestination({ hideListenMessage: true, write: (chunk) => output.push(chunk) })

    destination.write(`${JSON.stringify({ level: 30, time: 0, msg: 'Server listening at http://x:1' })}\n`)
    destination.end()

    expect(output).toHaveLength(0)
  })
})

describe('createLogger', () => {
  it('menulis JSON satu baris di mode json', () => {
    const { stream, read } = memoryStream()
    const logger = createLogger({ format: 'json', destination: stream })

    logger.info({ request: { method: 'GET', path: '/api/v1/health', status: 200, ms: 3 } })
    logger.warn({ code: 'X' }, 'hati-hati')

    const lines = read()
    expect(lines).toHaveLength(2)
    const first = JSON.parse(lines[0] ?? '{}') as { request?: { path?: string } }
    expect(first.request?.path).toBe('/api/v1/health')
  })

  it('menulis baris rapi di mode pretty', () => {
    const output: string[] = []
    const destination = createPrettyDestination({ write: (chunk) => output.push(chunk) })
    const logger = createLogger({ format: 'pretty', destination })

    logger.info({ request: { method: 'POST', path: '/api/v1/connections', status: 201, ms: 42 } })

    expect(output.join('')).toMatch(/POST.*\/api\/v1\/connections.*201.*42ms/)
  })

  it('meredaksi kredensial sebelum ditulis', () => {
    const { stream, read } = memoryStream()
    const logger = createLogger({ format: 'json', destination: stream })

    logger.info({ password: 'rahasia123' }, 'login')

    expect(read().join('')).not.toContain('rahasia123')
  })

  it('menghormati LOG_LEVEL', () => {
    const { stream, read } = memoryStream()
    const logger = createLogger({ format: 'json', destination: stream, env: { LOG_LEVEL: 'warn' } })

    logger.info('tidak boleh muncul')
    logger.warn('muncul')

    const lines = read()
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('muncul')
  })
})

describe('formatBanner', () => {
  it('memuat alamat, cara login, dan folder data', () => {
    const banner = formatBanner({
      version: '1.1.0',
      url: 'http://127.0.0.1:8080',
      username: 'root',
      passwordEnabled: false,
      storageDir: '/srv/datapro/storage',
      webUiDir: '/srv/datapro/apps/web/dist',
    })

    expect(banner).toContain('DataPro Admin Panel v1.1.0')
    expect(banner).toContain('http://127.0.0.1:8080')
    expect(banner).toContain('root (tanpa password)')
    expect(banner).toContain('/srv/datapro/storage')
    expect(banner).not.toContain('\u001b[')
  })

  it('menandai login berpassword dan UI yang belum dibangun', () => {
    const banner = formatBanner({
      version: '1.1.0',
      url: 'http://0.0.0.0:9000',
      username: 'admin',
      passwordEnabled: true,
      storageDir: './storage',
      webUiDir: null,
      color: true,
    })

    expect(banner).toContain('admin (dengan password)')
    expect(banner).not.toContain('  UI')
    expect(banner).toContain('\u001b[')
  })
})

describe('resolveDisplayUrl', () => {
  it('memakai host apa adanya untuk bind spesifik', () => {
    expect(resolveDisplayUrl('127.0.0.1', 8080)).toBe('http://127.0.0.1:8080')
    expect(resolveDisplayUrl('10.0.0.5', '9000')).toBe('http://10.0.0.5:9000')
  })

  it('menampilkan IP LAN saat server terbuka ke jaringan', () => {
    expect(resolveDisplayUrl('0.0.0.0', 8080, '192.168.1.7')).toBe('http://192.168.1.7:8080')
    expect(resolveDisplayUrl('::', 8080, '192.168.1.7')).toBe('http://192.168.1.7:8080')
  })

  it('kembali ke localhost bila IP LAN tidak diketahui', () => {
    expect(resolveDisplayUrl('0.0.0.0', 8080)).toBe('http://localhost:8080')
    expect(resolveDisplayUrl('0.0.0.0', 8080, '')).toBe('http://localhost:8080')
  })
})
