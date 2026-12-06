import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parsePluginManifest } from '@datapro/plugin-sdk/manifest'

/**
 * Test integrasi ringan: semua `plugin.json` yang ada di repo harus lolos
 * skema `@datapro/plugin-sdk`. Ini mencegah salah ketik izin masuk lewat
 * folder plugin (bukan lewat API registrasi).
 */
const pluginsRoot = path.resolve(process.cwd(), 'plugins')

function collectManifests(): string[] {
  const found: string[] = []
  for (const group of fs.readdirSync(pluginsRoot)) {
    const groupDir = path.join(pluginsRoot, group)
    if (!fs.statSync(groupDir).isDirectory()) continue
    for (const pluginDir of fs.readdirSync(groupDir)) {
      const manifest = path.join(groupDir, pluginDir, 'plugin.json')
      if (fs.existsSync(manifest)) found.push(manifest)
    }
  }
  return found
}

describe('manifest plugin di repo', () => {
  const manifests = collectManifests()

  it('menemukan minimal dua plugin contoh', () => {
    expect(manifests.length).toBeGreaterThanOrEqual(2)
  })

  it.each(manifests.map((file) => [path.relative(pluginsRoot, file), file]))(
    '%s lolos validasi skema',
    (_label, file) => {
      const raw = JSON.parse(fs.readFileSync(file as string, 'utf8')) as unknown
      const result = parsePluginManifest(raw)
      if (!result.ok) {
        throw new Error(`Manifest tidak valid: ${result.issues.join(' | ')}`)
      }
      expect(result.manifest.id.length).toBeGreaterThan(1)
    },
  )
})
