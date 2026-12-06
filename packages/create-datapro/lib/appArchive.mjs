/**
 * Memastikan yang diunduh benar-benar aplikasi DataPro.
 *
 * Ada dua kemungkinan arsip "salah" yang keduanya tidak boleh dipasang:
 *
 * 1. **Placeholder staged publishing.** Saat paket baru di-*stage*, npm membuat
 *    versi `0.0.0-stage` berisi `package.json` (`"stub": true`) + README saja —
 *    367 byte. Mengekstraknya menghasilkan folder "aplikasi" tanpa kode.
 * 2. **Arsip tak terduga** (halaman error HTML, tarball paket lain).
 *
 * Pemeriksaan di sini sengaja melihat **isi**, bukan hanya nama versi.
 */

import { extractTarGz } from './tar.mjs'

/** Versi placeholder npm (`0.0.0-stage`) dan sejenisnya. */
export function isPlaceholderVersion(version) {
  return /^0\.0\.0(-stage)?$/.test(String(version).trim())
}

export function isPrereleaseVersion(version) {
  return /-/.test(String(version).trim())
}

/**
 * @returns {{ ok: boolean, reason?: string, version?: string, fileCount?: number }}
 */
export function inspectAppArchive(gzBuffer, { expectedVersion } = {}) {
  let entries
  try {
    entries = extractTarGz(gzBuffer)
  } catch {
    return { ok: false, reason: 'arsip bukan .tar.gz yang valid' }
  }

  const files = entries.filter((entry) => entry.type === 'file')
  if (files.length === 0) return { ok: false, reason: 'arsip kosong' }

  const manifestEntry = files.find((entry) => entry.path === 'package.json')
  if (!manifestEntry) return { ok: false, reason: 'arsip tidak punya package.json' }

  let manifest
  try {
    manifest = JSON.parse(manifestEntry.data.toString('utf8'))
  } catch {
    return { ok: false, reason: 'package.json di dalam arsip rusak' }
  }

  if (manifest.stub === true) {
    return { ok: false, reason: 'arsip adalah placeholder staged publishing npm (stub: true)' }
  }
  if (manifest.name !== 'datapro-admin-panel') {
    return { ok: false, reason: `paket lain (${String(manifest.name)})` }
  }
  if (isPlaceholderVersion(manifest.version)) {
    return { ok: false, reason: `versi placeholder (${manifest.version})` }
  }
  if (expectedVersion && manifest.version !== expectedVersion) {
    return { ok: false, reason: `versi arsip ${manifest.version}, diharapkan ${expectedVersion}` }
  }

  // Penanda struktur: aplikasi selalu membawa server + web + scripts.
  const required = ['apps/server/package.json', 'apps/web/package.json', 'scripts/start.mjs']
  const missing = required.filter((path) => !files.some((entry) => entry.path === path))
  if (missing.length > 0) {
    return { ok: false, reason: `struktur aplikasi tidak lengkap (${missing.join(', ')} tidak ada)` }
  }

  return { ok: true, version: manifest.version, fileCount: files.length }
}
