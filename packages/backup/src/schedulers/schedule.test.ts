import { describe, expect, it } from 'vitest'
import {
  INTERVAL_MS,
  computeNextRun,
  describeInterval,
  isScheduleDue,
  retryDelayMs,
} from './schedule.js'

describe('interval & nextRun', () => {
  it('menghitung nextRun sesuai interval', () => {
    const now = Date.parse('2026-12-04T00:00:00.000Z')
    expect(computeNextRun('hourly', now)).toBe('2026-12-04T01:00:00.000Z')
    expect(computeNextRun('daily', now)).toBe('2026-12-05T00:00:00.000Z')
    expect(computeNextRun('weekly', now)).toBe('2026-12-11T00:00:00.000Z')
    expect(INTERVAL_MS.every6h).toBe(6 * 60 * 60 * 1000)
  })

  it('menerima objek Date sebagai titik awal', () => {
    const base = new Date('2026-12-04T00:00:00.000Z')
    expect(computeNextRun('every6h', base)).toBe('2026-12-04T06:00:00.000Z')
  })

  it('memberi label interval berbahasa Indonesia', () => {
    expect(describeInterval('daily')).toBe('Harian')
    expect(describeInterval('weekly')).toBe('Mingguan')
  })
})

describe('isScheduleDue', () => {
  const now = Date.parse('2026-12-04T12:00:00.000Z')

  it('jatuh tempo bila aktif dan nextRunAt sudah lewat', () => {
    expect(isScheduleDue({ enabled: true, nextRunAt: '2026-12-04T11:00:00.000Z' }, now)).toBe(true)
    expect(isScheduleDue({ enabled: true, nextRunAt: '2026-12-04T13:00:00.000Z' }, now)).toBe(false)
  })

  it('jadwal nonaktif atau bertanggal rusak tidak pernah jatuh tempo', () => {
    expect(isScheduleDue({ enabled: false, nextRunAt: '2026-12-04T01:00:00.000Z' }, now)).toBe(false)
    expect(isScheduleDue({ enabled: true, nextRunAt: 'bukan-tanggal' }, now)).toBe(false)
  })

  it('punya jeda coba-ulang 5 menit', () => {
    expect(retryDelayMs()).toBe(5 * 60 * 1000)
  })
})
