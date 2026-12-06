import { describe, expect, it } from 'vitest'
import {
  clip,
  formatClock,
  formatLogEntry,
  formatLogLine,
  isRequestEntry,
  levelLabel,
  type LogEntry,
} from './logFormat.js'

/** Waktu lokal tetap supaya hasil tidak bergantung zona waktu mesin uji. */
const FIXED = new Date(2026, 11, 6, 8, 12, 35).getTime()

const info = (extra: Partial<LogEntry> = {}): LogEntry => ({
  level: 30,
  time: FIXED,
  msg: 'halo',
  ...extra,
})

describe('levelLabel', () => {
  it('menerjemahkan level pino ke label', () => {
    expect(levelLabel(10)).toBe('TRACE')
    expect(levelLabel(20)).toBe('DEBUG')
    expect(levelLabel(30)).toBe('INFO')
    expect(levelLabel(40)).toBe('WARN')
    expect(levelLabel(50)).toBe('ERROR')
    expect(levelLabel(60)).toBe('FATAL')
  })

  it('jatuh ke INFO bila level tidak dikenal atau kosong', () => {
    expect(levelLabel(undefined)).toBe('INFO')
    expect(levelLabel(99)).toBe('INFO')
  })
})

describe('formatClock', () => {
  it('memakai jam lokal dari epoch-ms', () => {
    expect(formatClock({ time: FIXED })).toBe('08:12:35')
  })

  it('menerima string ISO dan waktu cadangan', () => {
    expect(formatClock({ time: '2026-12-06T08:12:35' })).toMatch(/^\d{2}:\d{2}:\d{2}$/)
    expect(formatClock({}, new Date(2026, 0, 2, 3, 4, 5))).toBe('03:04:05')
  })

  it('menandai waktu yang tidak valid', () => {
    expect(formatClock({ time: 'bukan tanggal' })).toBe('--:--:--')
  })
})

describe('clip', () => {
  it('membiarkan teks pendek', () => {
    expect(clip('/api/v1/health', 20)).toBe('/api/v1/health')
  })

  it('memotong dari kiri agar ujung endpoint tetap terbaca', () => {
    expect(clip('/api/v1/very/long/path', 12)).toBe('…y/long/path')
  })
})

describe('formatLogEntry — pesan biasa', () => {
  it('menyusun jam, level, dan pesan', () => {
    expect(formatLogEntry(info())).toBe('08:12:35  INFO   halo')
  })

  it('menambahkan field tambahan secara terurut dan menyembunyikan field internal', () => {
    const line = formatLogEntry(info({ code: 'DB_UNREACHABLE', attempt: 2, reqId: 'req-9', pid: 42 }))
    expect(line).toBe('08:12:35  INFO   halo  attempt=2 code=DB_UNREACHABLE')
  })

  it('mengutip nilai yang mengandung spasi', () => {
    expect(formatLogEntry(info({ target: 'mysql prod' }))).toContain('target="mysql prod"')
  })

  it('menampilkan stack trace error dengan indentasi', () => {
    const line = formatLogEntry(
      info({
        level: 50,
        msg: 'Gagal memuat koneksi',
        err: { type: 'Error', message: 'boom', stack: 'Error: boom\n    at foo (a.ts:1:1)\n    at bar (b.ts:2:2)' },
      }),
    )
    expect(line.split('\n')[0]).toBe('08:12:35  ERROR  Gagal memuat koneksi')
    expect(line).toContain('at foo (a.ts:1:1)')
    expect(line.split('\n')).toHaveLength(3)
  })

  it('membatasi jumlah baris stack trace', () => {
    const stack = ['Error: boom', ...Array.from({ length: 50 }, (_, i) => `    at frame${i} (f.ts:1:1)`)].join('\n')
    const line = formatLogEntry(info({ level: 50, err: { stack } }))
    expect(line.split('\n').length).toBeLessThanOrEqual(9)
  })

  it('memberi warna hanya bila diminta', () => {
    expect(formatLogEntry(info(), { color: true })).toContain('\u001b[36m')
    expect(formatLogEntry(info(), { color: false })).not.toContain('\u001b[')
  })

  it('menangani entri tanpa pesan', () => {
    expect(formatLogEntry({ level: 40, time: FIXED, code: 'X' })).toBe('08:12:35  WARN   code=X')
    expect(formatLogEntry({ level: 40, time: FIXED })).toBe('08:12:35  WARN   (tanpa pesan)')
  })
})

describe('formatLogEntry — baris request', () => {
  const requestEntry = (status: number, path = '/api/v1/connections', ms = 11): LogEntry => ({
    level: status >= 500 ? 50 : 30,
    time: FIXED,
    reqId: 'req-3',
    request: { method: 'GET', path, status, ms },
  })

  it('mengenali entri request', () => {
    expect(isRequestEntry(requestEntry(200))).toBe(true)
    expect(isRequestEntry(info())).toBe(false)
  })

  it('menyusun satu baris rapi tanpa reqId', () => {
    const line = formatLogEntry(requestEntry(200))
    expect(line).toBe('08:12:35  HTTP   GET   /api/v1/connections' + ' '.repeat(19) + '200  11ms')
  })

  it('menampilkan durasi dalam detik bila ≥ 1000ms', () => {
    expect(formatLogEntry(requestEntry(200, '/x', 1234))).toContain('1.2s')
  })

  it('mewarnai status sesuai kelasnya', () => {
    expect(formatLogEntry(requestEntry(200), { color: true })).toContain('\u001b[32m200')
    expect(formatLogEntry(requestEntry(404), { color: true })).toContain('\u001b[33m404')
    expect(formatLogEntry(requestEntry(500), { color: true })).toContain('\u001b[31m500')
  })

  it('memotong path panjang agar kolom status tetap sejajar', () => {
    const line = formatLogEntry(requestEntry(200, `/api/v1/${'x'.repeat(80)}`))
    expect(line).toContain('…')
    expect(line.trimEnd()).toMatch(/200\s+11ms$/)
  })
})

describe('formatLogLine', () => {
  it('mengubah JSON pino menjadi teks', () => {
    expect(formatLogLine(JSON.stringify(info()))).toBe('08:12:35  INFO   halo')
  })

  it('meneruskan baris non-JSON apa adanya', () => {
    expect(formatLogLine('bukan json sama sekali')).toBe('bukan json sama sekali')
  })

  it('mengabaikan baris kosong', () => {
    expect(formatLogLine('')).toBeNull()
    expect(formatLogLine('   \n')).toBeNull()
  })

  it('menyembunyikan "Server listening" bila banner sudah memuat URL', () => {
    const entry = JSON.stringify({ level: 30, time: FIXED, msg: 'Server listening at http://127.0.0.1:8080' })
    expect(formatLogLine(entry, { hideListenMessage: true })).toBeNull()
    expect(formatLogLine(entry, { hideListenMessage: false })).toContain('Server listening at')
  })
})
