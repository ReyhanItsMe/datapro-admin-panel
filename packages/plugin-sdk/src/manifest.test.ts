import { describe, expect, it } from 'vitest'
import {
  hasRunnableEntry,
  parsePluginManifest,
  summarizePermissions,
} from './manifest.js'

const validManifest = {
  id: 'erd-pro-exporter',
  name: 'ERD & Schema Visualizer',
  version: '1.1.0',
  description: 'Menyediakan rendering relasi FK lintas dialek SQL.',
  permissions: ['metadata:read', 'ui:structure-erd'],
  compatible: true,
  enabled: true,
  entry: { server: 'server.ts', client: 'client.ts' },
}

describe('parsePluginManifest', () => {
  it('menerima manifest valid apa adanya', () => {
    const result = parsePluginManifest(validManifest)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.manifest.id).toBe('erd-pro-exporter')
      expect(result.manifest.permissions).toEqual([
        'metadata:read',
        'ui:structure-erd',
      ])
    }
  })

  it('mengisi default untuk version & permissions', () => {
    const result = parsePluginManifest({
      id: 'tanpa-versi',
      name: 'Tanpa Versi',
      description: 'Plugin tanpa version dan permissions.',
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.manifest.version).toBe('1.0.0')
      expect(result.manifest.permissions).toEqual([])
    }
  })

  it('menolak izin yang salah ketik dan menyebut izin yang valid', () => {
    const result = parsePluginManifest({
      ...validManifest,
      permissions: ['metadata:readd'],
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues[0]).toContain('Izin tidak dikenal: metadata:readd')
      expect(result.issues[0]).toContain('Izin yang valid: metadata:read')
    }
  })

  it('menolak id yang tidak sesuai pola', () => {
    for (const id of ['Erd Pro', 'a', '-mulai-hubung', 'pakai_garis_bawah']) {
      const result = parsePluginManifest({ ...validManifest, id })
      expect(result.ok, `id "${id}" seharusnya ditolak`).toBe(false)
    }
  })

  it('menolak field wajib yang kosong', () => {
    const result = parsePluginManifest({ id: 'plugin-uji', name: '', description: '' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.issues.length).toBeGreaterThan(0)
  })

  it('aman untuk input bukan objek', () => {
    for (const input of [null, undefined, 'teks', 42, []]) {
      expect(parsePluginManifest(input).ok).toBe(false)
    }
  })
})

describe('helper manifest', () => {
  it('hasRunnableEntry mengecek entry server/client', () => {
    const withEntry = parsePluginManifest(validManifest)
    expect(withEntry.ok && hasRunnableEntry(withEntry.manifest)).toBe(true)

    const tanpaEntry = parsePluginManifest({
      id: 'music-player',
      name: 'Music Player',
      description: 'Plugin tanpa entry, hanya aset.',
    })
    expect(tanpaEntry.ok && hasRunnableEntry(tanpaEntry.manifest)).toBe(false)
  })

  it('summarizePermissions memisahkan izin dikenal & tidak dikenal', () => {
    const summary = summarizePermissions(['ui:panel', 'root:everything'])
    expect(summary.granted).toEqual(['ui:panel'])
    expect(summary.unknown).toEqual(['root:everything'])
  })
})
