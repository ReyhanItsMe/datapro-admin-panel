/**
 * Dari mana kode aplikasi diambil.
 *
 * Urutan default: registry npm → tarball rilis GitHub. Registry dipilih lebih dulu
 * karena `create-datapro` sendiri dipasang dari npm; GitHub hanya cadangan supaya
 * scaffolder tetap bekerja walau paket aplikasi belum sempat di-publish.
 */

import { inspectAppArchive, isPlaceholderVersion } from './appArchive.mjs'

export const APP_PACKAGE = 'datapro-admin-panel'
export const DEFAULT_REGISTRY = 'https://registry.npmjs.org'
export const GITHUB_REPO = 'ReyhanItsMe/datapro-admin-panel'

/** Registry bisa diganti lewat `DATAPRO_REGISTRY` (mis. registry privat). */
export function resolveRegistry(env = process.env) {
  const value = env.DATAPRO_REGISTRY
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : DEFAULT_REGISTRY
}

export function buildRegistryTarballUrl(version, registry = DEFAULT_REGISTRY) {
  return `${registry.replace(/\/$/, '')}/${APP_PACKAGE}/-/${APP_PACKAGE}-${version}.tgz`
}

export function buildGithubTarballUrl(version, repo = GITHUB_REPO) {
  return `https://codeload.github.com/${repo}/tar.gz/refs/tags/v${version}`
}

/**
 * URL `package-lock.json` pada tag rilis.
 *
 * npm **selalu** membuang `package-lock.json` dari tarball yang di-publish, jadi
 * tanpa langkah ini instalasi akan me-resolve ulang seluruh pohon dependensi
 * (lebih lambat dan tidak deterministik). Lockfile diambil terpisah dari tag.
 */
export function buildLockfileUrl(version, repo = GITHUB_REPO) {
  return `https://raw.githubusercontent.com/${repo}/v${version}/package-lock.json`
}

async function fetchOk(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: { 'user-agent': 'create-datapro' } })
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} untuk ${url}`)
    error.status = response.status
    throw error
  }
  return response
}

/** Versi terbaru dari registry; `null` bila paket/registry tidak terjangkau. */
export async function resolveLatestVersion({ fetchImpl = fetch, registry = DEFAULT_REGISTRY } = {}) {
  try {
    const response = await fetchOk(`${registry.replace(/\/$/, '')}/${APP_PACKAGE}/latest`, fetchImpl)
    const meta = await response.json()
    return typeof meta.version === 'string' ? meta.version : null
  } catch {
    return null
  }
}

/**
 * Unduh arsip aplikasi. Mengembalikan `{ buffer, source }` atau melempar error
 * berisi daftar percobaan yang sudah gagal — supaya pesan ke pengguna jelas.
 */
export async function downloadApp({
  version,
  fetchImpl = fetch,
  registry = DEFAULT_REGISTRY,
  repo = GITHUB_REPO,
  source = 'auto',
} = {}) {
  const all = [
    { source: 'npm', url: buildRegistryTarballUrl(version, registry) },
    { source: 'github', url: buildGithubTarballUrl(version, repo) },
  ]
  const attempts = source === 'auto' ? all : all.filter((attempt) => attempt.source === source)
  const failures = []

  for (const attempt of attempts) {
    let buffer
    try {
      const response = await fetchOk(attempt.url, fetchImpl)
      buffer = Buffer.from(await response.arrayBuffer())
    } catch (error) {
      failures.push(`${attempt.source}: ${error.message}`)
      continue
    }

    // Isi diperiksa, bukan hanya status HTTP: tarball placeholder staging tetap
    // berstatus 200 walau hanya berisi package.json + README.
    const check = inspectAppArchive(buffer, { expectedVersion: version })
    if (check.ok) return { buffer, source: attempt.source, url: attempt.url }
    failures.push(`${attempt.source}: ${check.reason}`)
  }

  throw new Error(`Gagal mengunduh DataPro v${version} — ${failures.join('; ')}`)
}

/**
 * Ambil lockfile rilis. `null` bila tidak tersedia (mis. tag belum dibuat) —
 * dalam hal itu `npm install` biasa tetap berjalan, hanya tanpa jaminan versi.
 */
export async function downloadLockfile({ version, fetchImpl = fetch, repo = GITHUB_REPO } = {}) {
  try {
    const response = await fetchOk(buildLockfileUrl(version, repo), fetchImpl)
    const text = await response.text()
    return text.trimStart().startsWith('{') ? text : null
  } catch {
    return null
  }
}
