import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatCompactNumber,
  formatDateTimeId,
  formatPercent,
  formatUptime,
} from './format.js'

describe('formatBytes', () => {
  it('memilih satuan yang sesuai', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB')
    expect(formatBytes(1.5 * 1024 * 1024 * 1024)).toBe('1.50 GB')
  })

  it('mengembalikan tanda pisah untuk nilai tidak valid', () => {
    expect(formatBytes(-1)).toBe('—')
    expect(formatBytes(Number.NaN)).toBe('—')
  })
})

describe('formatUptime', () => {
  it('memakai satuan Indonesia (d = detik, m = menit, j = jam)', () => {
    expect(formatUptime(45)).toBe('45d')
    expect(formatUptime(200)).toBe('3m 20d')
    expect(formatUptime(4 * 3600 + 36 * 60)).toBe('4j 36m')
  })

  it('aman untuk nilai negatif / tidak valid', () => {
    expect(formatUptime(-5)).toBe('—')
    expect(formatUptime(Number.NaN)).toBe('—')
  })
})

describe('formatPercent', () => {
  it('menjepit 0–100 dan mengatur jumlah desimal', () => {
    expect(formatPercent(81.26)).toBe('81.3%')
    expect(formatPercent(150)).toBe('100.0%')
    expect(formatPercent(-3)).toBe('0.0%')
    expect(formatPercent(12.345, 2)).toBe('12.35%')
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatCompactNumber', () => {
  it('menyingkat ribuan/jutaan dengan gaya Indonesia', () => {
    expect(formatCompactNumber(999)).toBe('999')
    expect(formatCompactNumber(1500)).toBe('1.5 rb')
    expect(formatCompactNumber(2_400_000)).toBe('2.4 jt')
    expect(formatCompactNumber(3_000_000_000)).toBe('3.0 miliar')
  })
})

describe('formatDateTimeId', () => {
  it('mengembalikan input apa adanya bila tanggal tidak valid', () => {
    expect(formatDateTimeId('bukan-tanggal')).toBe('bukan-tanggal')
  })

  it('memformat tanggal valid dengan locale Indonesia', () => {
    const formatted = formatDateTimeId('2026-12-04T10:30:00.000Z')
    expect(formatted).toMatch(/2026/u)
    expect(formatted.length).toBeGreaterThan(8)
  })
})
