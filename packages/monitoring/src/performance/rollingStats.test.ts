import { describe, expect, it } from 'vitest'
import {
  RollingWindow,
  maxValue,
  mean,
  percentile,
  summarizeSeries,
} from './rollingStats.js'

describe('mean & maxValue', () => {
  it('mengabaikan nilai non-finite', () => {
    expect(mean([1, 2, Number.NaN, 3])).toBe(2)
    expect(mean([])).toBe(0)
    expect(maxValue([1, 9, 3])).toBe(9)
    expect(maxValue([])).toBe(0)
  })
})

describe('percentile', () => {
  it('memakai interpolasi linear (PERCENTILE.INC)', () => {
    const values = [10, 20, 30, 40, 50]
    expect(percentile(values, 0)).toBe(10)
    expect(percentile(values, 50)).toBe(30)
    expect(percentile(values, 100)).toBe(50)
    expect(percentile(values, 25)).toBe(20)
  })

  it('aman untuk satu nilai dan daftar kosong', () => {
    expect(percentile([7], 95)).toBe(7)
    expect(percentile([], 95)).toBe(0)
  })

  it('menjepit p di luar 0–100', () => {
    const values = [1, 2, 3]
    expect(percentile(values, -10)).toBe(1)
    expect(percentile(values, 500)).toBe(3)
  })
})

describe('summarizeSeries', () => {
  it('meringkas deret dengan satu desimal', () => {
    const summary = summarizeSeries([10, 20, 30])
    expect(summary).toEqual({
      count: 3,
      mean: 20,
      min: 10,
      max: 30,
      p50: 20,
      p95: 29,
    })
  })

  it('memberi ringkasan nol untuk deret kosong', () => {
    expect(summarizeSeries([])).toEqual({
      count: 0,
      mean: 0,
      min: 0,
      max: 0,
      p50: 0,
      p95: 0,
    })
  })
})

describe('RollingWindow', () => {
  it('menyimpan hanya `capacity` sampel terakhir', () => {
    const window = new RollingWindow(3)
    window.push(1)
    window.push(2)
    window.push(3)
    window.push(4)
    expect(window.list()).toEqual([2, 3, 4])
    expect(window.size).toBe(3)
  })

  it('mengabaikan nilai non-finite dan mendukung ringkasan', () => {
    const window = new RollingWindow(5)
    window.push(Number.NaN)
    window.push(10)
    window.push(20)
    expect(window.summary().mean).toBe(15)
    window.clear()
    expect(window.size).toBe(0)
  })
})
