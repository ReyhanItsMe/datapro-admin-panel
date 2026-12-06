#!/usr/bin/env node
/**
 * Satu perintah untuk semua: `npm start`.
 *
 * Urutan otomatis (semua idempoten):
 *   1. cek versi Node
 *   2. audit lockfile — lockfile yang menunjuk registry untuk paket `@datapro/*`
 *      otomatis dikarantina (diberi nama .bak) supaya install ulang berhasil
 *   3. `npm install` bila `node_modules` belum ada / lockfile lebih baru /
 *      sudah dikarantina — dan **memulihkan diri** bila install gagal
 *   4. wizard penyiapan bila `datapro.config.json` belum ada
 *   5. `npm run build` bila hasil build belum ada atau sumber lebih baru
 *   6. jalankan server (UI + API di satu port)
 *
 * Opsi:
 *   --yes / -y        penyiapan non-interaktif (nilai bawaan)
 *   --no-install      lewati langkah npm install
 *   --no-build        lewati langkah build
 *   --force-build     build ulang tanpa cek umur berkas
 *   --dry-run         jalankan semua langkah kecuali server (untuk CI/uji)
 *   --doctor          hanya laporkan kondisi lingkungan lalu keluar
 *   --port <n>        timpa port dari konfigurasi
 *   --host <host>     timpa host dari konfigurasi
 */

import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runSetup } from './setup.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIN_NODE = [20, 19, 0]
/** Nama paket internal monorepo; tidak boleh diambil dari registry publik. */
const INTERNAL_SCOPE = '@datapro/'

const COLOR = process.env.NO_COLOR === undefined && process.stdout.isTTY
const bold = (text) => (COLOR ? `\u001b[1m${text}\u001b[0m` : text)
const dim = (text) => (COLOR ? `\u001b[2m${text}\u001b[0m` : text)
const green = (text) => (COLOR ? `\u001b[32m${text}\u001b[0m` : text)
const red = (text) => (COLOR ? `\u001b[31m${text}\u001b[0m` : text)
const yellow = (text) => (COLOR ? `\u001b[33m${text}\u001b[0m` : text)

const step = (index, total, message) => console.log(`${bold(`[${index}/${total}]`)} ${message}`)
const ok = (message) => console.log(`      ${green('✓')} ${message}`)
const info = (message) => console.log(`      ${yellow('→')} ${message}`)
const skip = (message) => console.log(`      ${dim(`↷ ${message}`)}`)

function parseArgs(argv) {
  const options = {
    yes: false,
    install: true,
    build: true,
    forceBuild: false,
    dryRun: false,
    doctor: false,
    env: {},
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => argv[(i += 1)]
    if (arg === '--yes' || arg === '-y') options.yes = true
    else if (arg === '--no-install') options.install = false
    else if (arg === '--no-build') options.build = false
    else if (arg === '--force-build') options.forceBuild = true
    else if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--doctor') options.doctor = true
    else if (arg === '--port') options.env.DATAPRO_PORT = next()
    else if (arg === '--host') options.env.DATAPRO_HOST = next()
    else if (arg === '--help' || arg === '-h') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0])
      process.exit(0)
    }
  }
  return options
}

/* ------------------------------------------------------------------ audit */

/**
 * Periksa `package-lock.json` tanpa menyentuh jaringan.
 *
 * Kasus yang ditangkap: lockfile lama yang memuat entri `node_modules/@datapro/*`
 * tanpa `"link": true`. Entri seperti itu membuat npm mengunduh paket internal
 * dari registry publik → `404 Not Found - GET /@datapro%2f…`.
 */
export function inspectLockfile(repoRoot = REPO_ROOT) {
  const lockPath = path.join(repoRoot, 'package-lock.json')
  if (!fs.existsSync(lockPath)) {
    return { status: 'missing', path: lockPath, badEntries: [], detail: 'package-lock.json tidak ada' }
  }

  let lock
  try {
    lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
  } catch (error) {
    return {
      status: 'unparsable',
      path: lockPath,
      badEntries: [],
      detail: `package-lock.json tidak bisa dibaca: ${error.message}`,
    }
  }

  const packages = lock.packages ?? {}
  const badEntries = []
  for (const [entry, value] of Object.entries(packages)) {
    if (!entry.includes(`node_modules/${INTERNAL_SCOPE}`)) continue
    if (value && value.link === true) continue
    badEntries.push(entry)
  }

  if (badEntries.length > 0) {
    return {
      status: 'workspace-not-linked',
      path: lockPath,
      badEntries,
      detail: `${badEntries.length} paket internal di lockfile tidak tertaut ke workspace`,
    }
  }

  return { status: 'ok', path: lockPath, badEntries: [], detail: 'lockfile konsisten' }
}

/** Pindahkan lockfile bermasalah ke samping agar `npm install` menyusun ulang. */
export function quarantineLockfile(lockfile, repoRoot = REPO_ROOT) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = path.join(repoRoot, `package-lock.json.bak-${stamp}`)
  fs.renameSync(lockfile.path, backup)
  return backup
}

function needsInstall(repoRoot = REPO_ROOT) {
  const nodeModules = path.join(repoRoot, 'node_modules')
  if (!fs.existsSync(nodeModules)) return 'node_modules belum ada'
  const stampFile = path.join(nodeModules, '.package-lock.json')
  const lockFile = path.join(repoRoot, 'package-lock.json')
  if (!fs.existsSync(stampFile)) return 'penanda install belum ada'
  if (fs.existsSync(lockFile) && fs.statSync(lockFile).mtimeMs > fs.statSync(stampFile).mtimeMs) {
    return 'package-lock.json lebih baru dari node_modules'
  }
  return null
}

function newestMtime(dir, extensions) {
  let newest = 0
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop()
    let entries
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue
      const absolute = path.join(current, entry.name)
      if (entry.isDirectory()) stack.push(absolute)
      else if (entry.isFile() && (!extensions || extensions.includes(path.extname(entry.name)))) {
        const { mtimeMs } = fs.statSync(absolute)
        if (mtimeMs > newest) newest = mtimeMs
      }
    }
  }
  return newest
}

/**
 * Baca `apps/server/dist/build-info.json` (ditanam saat build).
 *
 * Bila tidak ada, `dist` dibangun sebelum penanda ini diperkenalkan — itu sendiri
 * sudah alasan untuk membangun ulang.
 */
export function readBuildInfo(repoRoot = REPO_ROOT) {
  const infoPath = path.join(repoRoot, 'apps', 'server', 'dist', 'build-info.json')
  if (!fs.existsSync(infoPath)) return null
  try {
    return JSON.parse(fs.readFileSync(infoPath, 'utf8'))
  } catch {
    return null
  }
}

function readSourceVersion(repoRoot = REPO_ROOT) {
  try {
    return JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version ?? null
  } catch {
    return null
  }
}

/**
 * Apakah `dist` benar-benar berasal dari sumber yang sekarang?
 *
 * Ini menangkap kasus yang tidak terlihat oleh perbandingan mtime: `dist` hasil
 * build versi lama yang mtime-nya justru lebih baru daripada berkas sumber baru
 * (mis. setelah mengekstrak zip rilis di atas folder lama).
 */
export function checkBuildVersion(repoRoot = REPO_ROOT) {
  const info = readBuildInfo(repoRoot)
  if (!info) return 'penanda build belum ada (dibangun sebelum v1.1.1)'
  const source = readSourceVersion(repoRoot)
  if (source && info.version && info.version !== source) {
    return `hasil build dari v${info.version}, sumber sekarang v${source}`
  }
  return null
}

function needsBuild(repoRoot = REPO_ROOT) {
  const serverEntry = path.join(repoRoot, 'apps', 'server', 'dist', 'index.js')
  const webEntry = path.join(repoRoot, 'apps', 'web', 'dist', 'index.html')
  if (!fs.existsSync(serverEntry)) return 'hasil build server belum ada'
  if (!fs.existsSync(webEntry)) return 'hasil build web belum ada'

  // Versi diperiksa sebelum mtime: build lama bisa punya mtime lebih baru.
  const versionProblem = checkBuildVersion(repoRoot)
  if (versionProblem) return versionProblem

  const newestSource = Math.max(
    newestMtime(path.join(repoRoot, 'apps', 'server', 'src'), ['.ts']),
    newestMtime(path.join(repoRoot, 'apps', 'web', 'src'), ['.ts', '.tsx', '.css']),
    newestMtime(path.join(repoRoot, 'packages'), ['.ts', '.json']),
  )
  const oldestBuild = Math.min(fs.statSync(serverEntry).mtimeMs, fs.statSync(webEntry).mtimeMs)
  if (newestSource > oldestBuild) return 'kode sumber lebih baru dari hasil build'
  return null
}

/* --------------------------------------------------------------- eksekusi */

function checkNodeVersion({ quiet = false } = {}) {
  const current = process.versions.node.split('.').map(Number)
  const tooOld =
    current[0] < MIN_NODE[0] ||
    (current[0] === MIN_NODE[0] && current[1] < MIN_NODE[1])
  if (tooOld) {
    console.error(
      `\n${red('✗')} Node.js ${MIN_NODE.join('.')}+ dibutuhkan (terpasang: ${process.versions.node}).\n` +
        '  Disarankan Node.js 22 LTS. Upgrade: https://nodejs.org/en/download\n' +
        '  atau dengan nvm: nvm install 22 && nvm use 22\n',
    )
    process.exit(1)
  }
  if (!quiet) ok(`Node.js ${process.versions.node}`)
}

function runCommand(command, args, label, { extraEnv, quietHints = [] } = {}) {
  console.log(dim(`      $ ${extraEnv ? 'NODE_OPTIONS=… ' : ''}${command} ${args.join(' ')}`))
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...(extraEnv ?? {}) },
  })
  if (result.status !== 0) {
    console.error(`\n${red('✗')} ${label} gagal (kode ${result.status ?? 'sinyal'}).`)
    for (const hint of quietHints) console.error(`  ${hint}`)
    return result.status ?? 1
  }
  return 0
}

/**
 * Hapus `node_modules` yang tidak bisa dipercaya lagi.
 *
 * npm menyimpan salinan lockfile di `node_modules/.package-lock.json`. Bila salah
 * satu dari keduanya setengah jadi, npm 10 bisa berhenti dengan
 * `Cannot read properties of null (reading 'edgesOut')` dan tidak pernah pulih
 * sampai `node_modules` dibuang.
 */
export function discardNodeModules(repoRoot = REPO_ROOT) {
  const nodeModules = path.join(repoRoot, 'node_modules')
  if (!fs.existsSync(nodeModules)) return false
  fs.rmSync(nodeModules, { recursive: true, force: true, maxRetries: 3 })
  return true
}

/** Tambahkan batas memori ke NODE_OPTIONS yang sudah ada tanpa menghapus flag lain. */
export function withMemoryLimit(existing, megabytes = 2048) {
  const flags = (existing ?? '').trim().split(/\s+/).filter(Boolean)
  const alreadySet = flags.some((flag) => flag.startsWith('--max-old-space-size'))
  if (alreadySet) return flags.join(' ')
  return [...flags, `--max-old-space-size=${megabytes}`].join(' ')
}

const INSTALL_HINTS = [
  'Bila pesan menyebut "Cannot read properties of null (reading \'edgesOut\')",',
  'node_modules sisa install gagal harus dibuang:',
  '    rm -rf node_modules package-lock.json && npm install',
  'Bila pesan menyebut 404 untuk paket "@datapro/*", lockfile masih menunjuk registry:',
  '    rm -rf node_modules package-lock.json && npm install',
  'Bila proses terbunuh (kode 137 / OOM), mis. di Termux:',
  '    NODE_OPTIONS=--max-old-space-size=2048 npm install',
  'Bila jaringan lambat: npm install --prefer-offline',
]

const BUILD_HINTS = [
  'Bila gagal dengan "tsc: not found", dependensi belum lengkap: npm install',
  'Bila gagal karena memori: NODE_OPTIONS=--max-old-space-size=2048 npm run build',
]

/**
 * Pastikan dependensi terpasang, dengan pemulihan berjenjang.
 *
 * Setiap percobaan hanya dijalankan bila yang sebelumnya gagal:
 *   1. `npm install` biasa
 *   2. lockfile dikarantina  → install ulang dari manifest
 *   3. `--legacy-peer-deps`  → melewati bug arborist `edgesOut` saat lockfile
 *      tidak ada (npm 10 gagal menyusun peer set dari nol untuk `vitest`)
 *   4. batas memori dinaikkan → untuk Termux / VPS kecil (kode 137)
 */
function ensureDependencies() {
  const lockState = inspectLockfile()
  let quarantined = null

  if (lockState.status === 'workspace-not-linked' || lockState.status === 'unparsable') {
    info(`${lockState.detail} — lockfile dikarantina agar install ulang bersih.`)
    quarantined = quarantineLockfile(lockState)
    skip(`lockfile lama disimpan di ${path.basename(quarantined)}`)
    if (discardNodeModules()) skip('node_modules sisa install lama dibuang (sumber galat "edgesOut")')
  }

  const reason = quarantined ? 'lockfile dikarantina' : needsInstall()
  if (!reason) {
    skip('node_modules sudah mutakhir')
    return
  }

  info(`${reason}, menjalankan npm install…`)
  const baseArgs = ['install', '--no-audit', '--no-fund']

  let status = runCommand('npm', baseArgs, 'npm install')
  if (status === 0) {
    ok('dependensi terpasang')
    return
  }

  // 2. Karantina lockfile lalu coba lagi dari manifest.
  if (!quarantined) {
    info('Percobaan pertama gagal — mencoba sekali lagi dengan lockfile bersih.')
    try {
      quarantined = quarantineLockfile(inspectLockfile())
    } catch {
      // lockfile memang tidak ada
    }
    discardNodeModules()
    status = runCommand('npm', baseArgs, 'npm install')
    if (status === 0) {
      ok('dependensi terpasang')
      return
    }
  }

  // 3. Tanpa lockfile, npm 10 bisa berhenti dengan
  //    "Cannot read properties of null (reading 'edgesOut')" saat menyusun peer set.
  const legacyArgs = ['install', '--no-audit', '--no-fund', '--legacy-peer-deps']
  info('Mencoba lagi dengan --legacy-peer-deps (melewati bug peer set npm).')
  discardNodeModules()
  status = runCommand('npm', legacyArgs, 'npm install --legacy-peer-deps')
  if (status === 0) {
    ok('dependensi terpasang (mode --legacy-peer-deps)')
    return
  }

  // 4. Kehabisan memori di perangkat kecil.
  if (status === 137 || status === 134) {
    info('Proses kehabisan memori — mengulang dengan batas memori lebih tinggi.')
    discardNodeModules()
    status = runCommand('npm', legacyArgs, 'npm install (memori besar)', {
      extraEnv: { NODE_OPTIONS: withMemoryLimit(process.env.NODE_OPTIONS) },
    })
    if (status === 0) {
      ok('dependensi terpasang (dengan batas memori lebih tinggi)')
      return
    }
  }

  console.error(`\n${red('✗')} npm install gagal (kode ${status}).`)
  for (const hint of INSTALL_HINTS) console.error(`  ${hint}`)
  process.exit(status)
}

function readConfig(repoRoot = REPO_ROOT) {
  const configPath = process.env.DATAPRO_CONFIG_PATH
    ? path.resolve(process.env.DATAPRO_CONFIG_PATH)
    : path.join(repoRoot, 'datapro.config.json')
  if (!fs.existsSync(configPath)) return { configPath, config: null }
  try {
    return { configPath, config: JSON.parse(fs.readFileSync(configPath, 'utf8')) }
  } catch (error) {
    console.error(`\n${red('✗')} datapro.config.json tidak bisa dibaca: ${error.message}`)
    process.exit(1)
  }
}

/* ------------------------------------------------------------------ doctor */

function runDoctor() {
  console.log(bold('\nDataPro — laporan lingkungan\n'))

  const rows = []
  const current = process.versions.node.split('.').map(Number)
  const nodeOk =
    current[0] > MIN_NODE[0] || (current[0] === MIN_NODE[0] && current[1] >= MIN_NODE[1])
  rows.push(['Node.js', `${process.versions.node} (butuh ≥ ${MIN_NODE.join('.')})`, nodeOk])

  const npmVersion = spawnSync('npm', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' })
  rows.push(['npm', (npmVersion.stdout ?? '').trim() || 'tidak terdeteksi', npmVersion.status === 0])

  const lockState = inspectLockfile()
  rows.push([
    'package-lock.json',
    lockState.status === 'ok' ? 'konsisten' : `${lockState.status} — ${lockState.detail}`,
    lockState.status === 'ok' || lockState.status === 'missing',
  ])
  if (lockState.badEntries.length > 0) {
    rows.push(['  entri bermasalah', lockState.badEntries.slice(0, 3).join(', '), false])
  }

  const nodeModules = path.join(REPO_ROOT, 'node_modules')
  rows.push(['node_modules', fs.existsSync(nodeModules) ? 'ada' : 'belum terpasang', fs.existsSync(nodeModules)])

  const lockLinks = (() => {
    try {
      const core = path.join(nodeModules, INTERNAL_SCOPE, 'core')
      return fs.existsSync(core) ? fs.realpathSync(core) : null
    } catch {
      return null
    }
  })()
  rows.push([
    'tautan workspace',
    lockLinks && lockLinks.includes(`${path.sep}packages${path.sep}`) ? lockLinks : 'belum tertaut',
    Boolean(lockLinks),
  ])

  const { config } = readConfig()
  rows.push([
    'datapro.config.json',
    config
      ? `ada (admin: ${config.auth?.username ?? 'root'}, ${config.auth?.password ? 'password aktif' : 'tanpa password'})`
      : 'belum ada (wizard akan berjalan)',
    true,
  ])

  const buildInfo = readBuildInfo()
  const buildReason = needsBuild()
  rows.push([
    'hasil build',
    buildReason ? `${buildReason} → npm run build` : `mutakhir (v${buildInfo?.version ?? '?'})`,
    !buildReason,
  ])

  const width = Math.max(...rows.map(([label]) => label.length))
  for (const [label, value, good] of rows) {
    console.log(`  ${good ? green('✓') : yellow('!')} ${label.padEnd(width)}  ${value}`)
  }

  const problems = rows.filter(([, , good]) => !good)
  console.log(
    problems.length === 0
      ? `\n${green('Semua siap.')} Jalankan: npm start\n`
      : `\n${yellow(`${problems.length} hal perlu perhatian.`)} Jalankan: npm start (memperbaiki otomatis)\n`,
  )
  return problems.length === 0 ? 0 : 1
}

/* -------------------------------------------------------------------- main */

async function main() {
  const options = parseArgs(process.argv.slice(2))

  if (options.doctor) {
    process.exit(runDoctor())
  }

  const total = 5
  console.log(bold('\nDataPro Admin Panel — mulai\n'))

  step(1, total, 'Memeriksa lingkungan')
  checkNodeVersion()

  step(2, total, 'Dependensi')
  if (!options.install) {
    const lockState = inspectLockfile()
    if (lockState.status === 'workspace-not-linked') {
      info(`${lockState.detail} — jalankan tanpa --no-install agar diperbaiki otomatis.`)
    }
    skip('dilewati (--no-install)')
  } else {
    ensureDependencies()
  }

  step(3, total, 'Konfigurasi')
  const existing = readConfig()
  if (existing.config) {
    skip(`datapro.config.json sudah ada (${existing.config.auth?.username ?? 'root'})`)
  } else {
    await runSetup(
      [...(options.yes ? ['--yes'] : []), ...(process.stdin.isTTY ? [] : ['--no-interactive'])],
      REPO_ROOT,
    )
  }

  step(4, total, 'Build')
  if (!options.build) {
    skip('dilewati (--no-build)')
  } else {
    const reason = options.forceBuild ? 'diminta --force-build' : needsBuild()
    if (reason) {
      info(`${reason}, membangun…`)
      const status = runCommand('npm', ['run', 'build'], 'npm run build')
      if (status !== 0) {
        for (const hint of BUILD_HINTS) console.error(`  ${hint}`)
        process.exit(status)
      }
      ok('build selesai')
    } else {
      skip('hasil build sudah mutakhir')
    }
  }

  if (options.dryRun) {
    console.log(`\n${green('✓')} Semua langkah selesai (--dry-run: server tidak dijalankan).\n`)
    return
  }

  // Ringkasan URL/login/banner dicetak server itu sendiri
  // (`apps/server/src/logging/banner.ts`) supaya tidak ada dua sumber kebenaran
  // yang bisa berbeda — dulu baris di sini tetap menampilkan 8080 walau port
  // diatur lewat DATAPRO_PORT.
  step(5, total, 'Menjalankan server')
  console.log(dim('      ↷ tekan Ctrl+C untuk berhenti\n'))

  const child = spawn(process.execPath, [path.join(REPO_ROOT, 'apps', 'server', 'dist', 'index.js')], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...options.env },
  })

  const forward = (signal) => () => {
    if (!child.killed) child.kill(signal)
  }
  process.on('SIGINT', forward('SIGINT'))
  process.on('SIGTERM', forward('SIGTERM'))

  child.on('exit', (code, signal) => {
    if (signal) process.exit(0)
    process.exit(code ?? 0)
  })
}

// Bandingkan path asli: `argv[1]` bisa berupa symlink (mis. lewat node_modules/.bin).
const isMain = (() => {
  if (!process.argv[1]) return false
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  }
})()
if (isMain) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
