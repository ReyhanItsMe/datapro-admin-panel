import { describe, expect, it } from 'vitest'
import { CpuSampler, computeCpuSample, type CpuSampleDeps } from './cpuSampler.js'
import { BYTES_PER_MB, memoryPercent, memoryPressure, toMegabytes } from './memory.js'

describe('computeCpuSample', () => {
  it('menggabungkan sistem, proses, dan load average lalu dijepit 0–100', () => {
    const sample = computeCpuSample({
      processUserMicros: 0,
      processSystemMicros: 0,
      elapsedMs: 1000,
      cpuCount: 4,
      systemIdleDelta: 4000,
      systemTotalDelta: 4000,
      loadAverage1m: 0,
    })
    expect(sample.percent).toBe(0)
    expect(sample.systemPercent).toBe(0)

    const busy = computeCpuSample({
      processUserMicros: 0,
      processSystemMicros: 0,
      elapsedMs: 1000,
      cpuCount: 2,
      systemIdleDelta: 1000,
      systemTotalDelta: 4000,
      loadAverage1m: 1,
    })
    expect(busy.systemPercent).toBe(75)
    expect(busy.loadPercent).toBe(50)
    expect(busy.percent).toBe(75)
  })

  it('tidak pernah menghasilkan nilai di luar 0–100', () => {
    const overloaded = computeCpuSample({
      processUserMicros: 10_000_000,
      processSystemMicros: 5_000_000,
      elapsedMs: 50,
      cpuCount: 1,
      systemIdleDelta: 0,
      systemTotalDelta: 100,
      loadAverage1m: 40,
    })
    expect(overloaded.percent).toBe(100)
  })

  it('aman saat total delta sistem nol (sampel terlalu rapat)', () => {
    const sample = computeCpuSample({
      processUserMicros: 0,
      processSystemMicros: 0,
      elapsedMs: 0,
      cpuCount: 1,
      systemIdleDelta: 0,
      systemTotalDelta: 0,
      loadAverage1m: 0,
    })
    expect(sample.systemPercent).toBe(0)
    expect(sample.percent).toBe(0)
  })
})

describe('CpuSampler', () => {
  it('menghitung delta antar sampel dan memperbarui baseline', () => {
    let clock = 1000
    let idle = 5000
    let total = 10_000
    const deps: CpuSampleDeps = {
      readCpuTotals: () => ({ idle, total }),
      readProcessUsage: () => ({ user: 0, system: 0 }),
      readLoadAverage: () => 0,
      readCpuCount: () => 2,
      now: () => clock,
    }
    const sampler = new CpuSampler(deps)

    // Sampel 1: 1 detik, idle naik 500 dari total 2000 → 75% terpakai
    clock += 1000
    idle += 500
    total += 2000
    const first = sampler.sample()
    expect(first.systemPercent).toBe(75)
    expect(first.percent).toBe(75)

    // Sampel 2: idle naik 2000 dari total 2000 → 0%
    clock += 1000
    idle += 2000
    total += 2000
    expect(sampler.sample().systemPercent).toBe(0)
  })

  it('mengabaikan load average non-finite alih-alih melaporkan 0% atau 100%', () => {
    const deps: CpuSampleDeps = {
      readCpuTotals: () => ({ idle: 100, total: 100 }),
      readProcessUsage: () => ({ user: 0, system: 0 }),
      readLoadAverage: () => Number.POSITIVE_INFINITY,
      readCpuCount: () => 1,
      now: () => 0,
    }
    const sampler = new CpuSampler(deps)
    const sample = sampler.sample()
    expect(sample.loadPercent).toBe(0)
    expect(sample.systemPercent).toBe(0)
    expect(sample.percent).toBe(0)
  })
})

describe('memory', () => {
  it('mengonversi bytes ke megabyte satu desimal', () => {
    expect(toMegabytes(BYTES_PER_MB)).toBe(1)
    expect(toMegabytes(2.5 * BYTES_PER_MB)).toBe(2.5)
    expect(toMegabytes(-5)).toBe(0)
    expect(toMegabytes(Number.NaN)).toBe(0)
  })

  it('menghitung persentase pemakaian dengan aman', () => {
    expect(memoryPercent(512 * BYTES_PER_MB, 1024 * BYTES_PER_MB)).toBe(50)
    expect(memoryPercent(100, 0)).toBe(0)
    expect(memoryPercent(2048, 1024)).toBe(100)
  })

  it('memberi ambang tekanan memori', () => {
    expect(memoryPressure(50)).toBe('normal')
    expect(memoryPressure(75)).toBe('warn')
    expect(memoryPressure(95)).toBe('critical')
    expect(memoryPressure(Number.NaN)).toBe('normal')
  })
})
