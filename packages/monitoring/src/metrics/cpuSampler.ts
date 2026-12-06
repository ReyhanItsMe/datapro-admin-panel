/**
 * Pengukur CPU gabungan (proses + sistem + load average).
 *
 * Perhitungannya murni dan bisa diuji: sumber data (os.cpus, process.cpuUsage,
 * os.loadavg, Date.now) di-inject, sehingga test tidak perlu bergantung pada
 * kondisi mesin. Service cukup membungkus `defaultCpuDeps()`.
 */

export interface CpuTotals {
  idle: number
  total: number
}

export interface CpuSampleDeps {
  /** Total idle & total jiffy seluruh core saat ini. */
  readCpuTotals(): CpuTotals
  /** `process.cpuUsage()` — mikrodetik user/system sejak proses mulai. */
  readProcessUsage(): { user: number; system: number }
  /** Load average 1 menit. */
  readLoadAverage(): number
  readCpuCount(): number
  now(): number
}

export interface CpuSample {
  /** 0–100, satu desimal. */
  percent: number
  /** Kontribusi masing-masing sumber sebelum digabung (untuk diagnostik). */
  processPercent: number
  systemPercent: number
  loadPercent: number
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, round1(value)))
}

/** Hitung persentase CPU dari delta antar sampel (fungsi murni). */
export function computeCpuSample(input: {
  processUserMicros: number
  processSystemMicros: number
  elapsedMs: number
  cpuCount: number
  systemIdleDelta: number
  systemTotalDelta: number
  loadAverage1m: number
}): CpuSample {
  const cpuCount = Math.max(1, Math.floor(input.cpuCount))
  const elapsedMs = Math.max(50, input.elapsedMs)

  const processCpuMs =
    (input.processUserMicros + input.processSystemMicros) / 1000
  const processPercent = (processCpuMs / (elapsedMs * cpuCount)) * 100

  const systemPercent =
    input.systemTotalDelta > 0
      ? ((input.systemTotalDelta - input.systemIdleDelta) /
          input.systemTotalDelta) *
        100
      : 0

  // Load average non-finite (mis. NaN dari platform tertentu) diabaikan,
  // bukan dianggap 0% atau 100%.
  const loadPercent = Number.isFinite(input.loadAverage1m)
    ? (input.loadAverage1m / cpuCount) * 100
    : 0

  const safeProcess = clampPercent(processPercent)
  const safeSystem = clampPercent(systemPercent)
  const safeLoad = clampPercent(loadPercent)

  return {
    percent: clampPercent(Math.max(safeProcess, safeSystem, safeLoad)),
    processPercent: safeProcess,
    systemPercent: safeSystem,
    loadPercent: safeLoad,
  }
}

export class CpuSampler {
  private readonly deps: CpuSampleDeps
  private lastProcessUsage: { user: number; system: number }
  private lastCheckAt: number
  private lastSystemTotals: CpuTotals

  constructor(deps: CpuSampleDeps) {
    this.deps = deps
    this.lastProcessUsage = deps.readProcessUsage()
    this.lastCheckAt = deps.now()
    this.lastSystemTotals = deps.readCpuTotals()
  }

  sample(): CpuSample {
    const now = this.deps.now()
    const elapsedMs = now - this.lastCheckAt

    const currentUsage = this.deps.readProcessUsage()
    const deltaUser = currentUsage.user - this.lastProcessUsage.user
    const deltaSystem = currentUsage.system - this.lastProcessUsage.system
    this.lastProcessUsage = currentUsage
    this.lastCheckAt = now

    const currentTotals = this.deps.readCpuTotals()
    const idleDelta = currentTotals.idle - this.lastSystemTotals.idle
    const totalDelta = currentTotals.total - this.lastSystemTotals.total
    this.lastSystemTotals = currentTotals

    return computeCpuSample({
      processUserMicros: deltaUser,
      processSystemMicros: deltaSystem,
      elapsedMs,
      cpuCount: this.deps.readCpuCount(),
      systemIdleDelta: idleDelta,
      systemTotalDelta: totalDelta,
      loadAverage1m: this.deps.readLoadAverage(),
    })
  }
}
