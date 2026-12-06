import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_NAME, APP_VERSION, isBuildStale, readManifestVersion } from './version.js'

/**
 * Versi muncul di empat tempat (manifest, `version.ts`, badge README, rilis).
 * Uji ini menjaga dua yang paling mudah menyimpang.
 */
describe('identitas aplikasi', () => {
  const repoRoot = path.resolve(__dirname, '../../..')

  it('APP_VERSION sama dengan versi package.json root', () => {
    const rootManifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
      version: string
    }
    expect(APP_VERSION).toBe(rootManifest.version)
  })

  it('APP_VERSION sama dengan versi aplikasi server', () => {
    const serverManifest = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'apps', 'server', 'package.json'), 'utf8'),
    ) as { version: string }
    expect(APP_VERSION).toBe(serverManifest.version)
  })

  it('nama aplikasi dipakai di banner dan API', () => {
    expect(APP_NAME).toBe('DataPro Admin Panel')
  })
})

describe('deteksi build usang', () => {
  it('membaca versi manifest dari akar repo', () => {
    const repoRoot = path.resolve(__dirname, '../../..')
    const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as { version: string }
    expect(readManifestVersion(repoRoot)).toBe(manifest.version)
  })

  it('mengembalikan null bila manifest tidak ada', () => {
    expect(readManifestVersion('/tidak/ada/folder')).toBeNull()
  })

  it('menandai build usang hanya bila versinya berbeda', () => {
    expect(isBuildStale('1.0.0', '1.1.1')).toBe(true)
    expect(isBuildStale('1.1.1', '1.1.1')).toBe(false)
    expect(isBuildStale('1.1.1', null)).toBe(false)
  })
})
