import { describe, expect, it } from 'vitest'
import { ActivityLogBuffer } from './logBuffer.js'

function makeBuffer(limit = 3) {
  let clock = 1000
  let counter = 0
  const buffer = new ActivityLogBuffer({
    limit,
    now: () => (clock += 10),
    randomId: () => `r${(counter += 1)}`,
  })
  return buffer
}

describe('ActivityLogBuffer', () => {
  it('menaruh entri terbaru di depan dengan id & timestamp', () => {
    const buffer = makeBuffer()
    buffer.record('info', 'backup', 'Backup selesai')
    const entry = buffer.record('error', 'restore', 'Restore gagal')

    expect(entry.id).toBe('log-1020-r2')
    expect(entry.timestamp).toBe(new Date(1020).toISOString())
    expect(buffer.list()[0]?.message).toBe('Restore gagal')
  })

  it('membuang entri paling lama saat melewati batas', () => {
    const buffer = makeBuffer(3)
    buffer.record('info', 'a', '1')
    buffer.record('info', 'b', '2')
    buffer.record('warn', 'c', '3')
    buffer.record('error', 'd', '4')

    expect(buffer.size).toBe(3)
    const messages = buffer.list().map((entry) => entry.message)
    expect(messages).toEqual(['4', '3', '2'])
  })

  it('menghitung entri per level', () => {
    const buffer = makeBuffer(10)
    buffer.record('info', 'a', '1')
    buffer.record('warn', 'b', '2')
    buffer.record('error', 'c', '3')
    buffer.record('error', 'd', '4')

    expect(buffer.countByLevel()).toEqual({ info: 1, warn: 1, error: 2 })
  })

  it('clear mengosongkan buffer dan list mengembalikan salinan', () => {
    const buffer = makeBuffer(10)
    buffer.record('info', 'a', '1')
    const snapshot = buffer.list()
    snapshot.push({ id: 'x', level: 'info', source: 'x', message: 'x', timestamp: '' })
    expect(buffer.size).toBe(1)

    buffer.clear()
    expect(buffer.size).toBe(0)
    expect(buffer.capacity).toBe(10)
  })
})
