#!/usr/bin/env node
/**
 * Menulis `dist/build-info.json` setelah `tsc` selesai.
 *
 * Gunanya: membuktikan **kode mana** yang benar-benar ada di dalam `dist`.
 * Tanpa penanda ini, `dist` lama (mis. hasil build v1.0.0) tetap tampak "mutakhir"
 * karena mtime-nya bisa lebih baru daripada sumbernya — persis kasus yang membuat
 * `npm run start:prod` menyajikan log versi lama tanpa peringatan apa pun.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(packageDir, '../..')

const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'))
const rootManifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'))

const info = {
  name: manifest.name,
  version: rootManifest.version ?? manifest.version,
  builtAt: new Date().toISOString(),
  node: process.version,
}

const outputPath = path.join(packageDir, 'dist', 'build-info.json')
fs.mkdirSync(path.dirname(outputPath), { recursive: true })
fs.writeFileSync(outputPath, `${JSON.stringify(info, null, 2)}\n`)

console.log(`      ✓ penanda build: v${info.version} (${info.builtAt})`)
