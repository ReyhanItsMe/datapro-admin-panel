/** Statistik deret angka: rata-rata, puncak, persentil, dan jendela bergulir. */

export function mean(values: readonly number[]): number {
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length === 0) return 0
  const total = finite.reduce((sum, value) => sum + value, 0)
  return total / finite.length
}

export function maxValue(values: readonly number[]): number {
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length === 0) return 0
  return Math.max(...finite)
}

/**
 * Persentil dengan interpolasi linear (metode yang sama dengan `PERCENTILE.INC`).
 * `p` dalam 0–100.
 */
export function percentile(values: readonly number[], p: number): number {
  const finite = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b)
  if (finite.length === 0) return 0
  const clamped = Math.min(100, Math.max(0, p))
  if (finite.length === 1) return finite[0] as number

  const rank = (clamped / 100) * (finite.length - 1)
  const lower = Math.floor(rank)
  const upper = Math.ceil(rank)
  const lowerValue = finite[lower] as number
  const upperValue = finite[upper] as number
  if (lower === upper) return lowerValue
  return lowerValue + (upperValue - lowerValue) * (rank - lower)
}

export interface SeriesSummary {
  count: number
  mean: number
  min: number
  max: number
  p50: number
  p95: number
}

export function summarizeSeries(values: readonly number[]): SeriesSummary {
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length === 0) {
    return { count: 0, mean: 0, min: 0, max: 0, p50: 0, p95: 0 }
  }
  return {
    count: finite.length,
    mean: Math.round(mean(finite) * 10) / 10,
    min: Math.min(...finite),
    max: Math.max(...finite),
    p50: Math.round(percentile(finite, 50) * 10) / 10,
    p95: Math.round(percentile(finite, 95) * 10) / 10,
  }
}

/** Jendela bergulir berukuran tetap untuk menyimpan sampel terakhir. */
export class RollingWindow {
  private readonly values: number[] = []
  private readonly capacity: number

  constructor(capacity = 30) {
    this.capacity = Math.max(1, Math.floor(capacity))
  }

  push(value: number): void {
    if (!Number.isFinite(value)) return
    this.values.push(value)
    if (this.values.length > this.capacity) this.values.shift()
  }

  list(): number[] {
    return [...this.values]
  }

  summary(): SeriesSummary {
    return summarizeSeries(this.values)
  }

  clear(): void {
    this.values.length = 0
  }

  get size(): number {
    return this.values.length
  }
}
