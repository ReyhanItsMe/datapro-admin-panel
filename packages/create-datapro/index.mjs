#!/usr/bin/env node
/**
 * `npx create-datapro [folder]` — pasang DataPro Admin Panel tanpa `git clone`.
 *
 * Alurnya sengaja sesingkat mungkin:
 *   1. tentukan folder tujuan (bawaan: datapro-admin-panel)
 *   2. unduh arsip rilis (npm registry, cadangan: GitHub)
 *   3. ekstrak
 *   4. `npm install` (bisa dilewati dengan --skip-install)
 *   5. cetak langkah berikutnya: `cd <folder> && npm start`
 *
 * Setelah itu `npm start` yang mengurus wizard, build, dan server.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { extractTarGz } from './lib/tar.mjs'
import { isPlaceholderVersion } from './lib/appArchive.mjs'
import {
  APP_PACKAGE,
  downloadApp,
  downloadLockfile,
  resolveLatestVersion,
  resolveRegistry,
} from './lib/source.mjs'

const MIN_NODE = [20, 19, 0]
const HELP = `create-datapro — pasang DataPro Admin Panel tanpa git clone

Pemakaian:
  npx create-datapro [folder] [opsi]

Opsi:
  --version <x>      versi DataPro yang dipasang (bawaan: terbaru)
  --source <x>       npm | github | auto (bawaan: auto)
  --skip-install     jangan jalankan npm install
  --force            timpa folder yang sudah ada isinya
  --yes, -y          non-interaktif (nilai bawaan)
  --help, -h         tampilkan bantuan ini

Contoh:
  npx create-datapro
  npx create-datapro panel-saya
  npx create-datapro panel-saya --version 1.2.0
`

const COLOR = process.env.NO_COLOR === undefined && process.stdout.isTTY
const c = (code) => (text) => (COLOR ? `\u001b[${code}m${text}\u001b[0m` : text)
const bold = c('1')
const dim = c('2')
const green = c('32')
const red = c('31')
const yellow = c('33')
const cyan = c('36')

export function parseArgs(argv = []) {
  const options = {
    dir: null,
    version: null,
    source: 'auto',
    install: true,
    force: false,
    yes: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => argv[(i += 1)]
    if (arg === '--version') options.version = next() ?? null
    else if (arg === '--source') {
      const value = next()
      if (value !== 'npm' && value !== 'github' && value !== 'auto') {
        throw new Error(`--source harus npm, github, atau auto (diberikan: ${value ?? 'kosong'})`)
      }
      options.source = value
    }
    else if (arg === '--skip-install') options.install = false
    else if (arg === '--force') options.force = true
    else if (arg === '--yes' || arg === '-y') options.yes = true
    else if (arg === '--help' || arg === '-h') options.help = true
    else if (arg.startsWith('-')) throw new Error(`Opsi tidak dikenal: ${arg}`)
    else if (options.dir === null) options.dir = arg
    else throw new Error(`Argumen berlebih: ${arg}`)
  }
  return options
}

export function checkNode(versionString = process.versions.node) {
  const [major, minor] = versionString.split('.').map(Number)
  if (major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1])) {
    return `Node.js ${MIN_NODE.join('.')}+ dibutuhkan (terpasang: ${versionString}). Coba: nvm install 22`
  }
  return null
}

/** Folder tujuan harus kosong / belum ada, kecuali --force. */
export function validateTarget(dir, { force = false, fsImpl = fs } = {}) {
  if (!fsImpl.existsSync(dir)) return null
  const stat = fsImpl.statSync(dir)
  if (!stat.isDirectory()) return `${dir} sudah ada dan bukan folder.`
  const contents = fsImpl.readdirSync(dir).filter((name) => name !== '.DS_Store')
  if (contents.length === 0 || force) return null
  return `${dir} sudah ada dan tidak kosong. Pakai --force untuk menimpa, atau pilih folder lain.`
}

export function writeEntries(entries, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true })
  let files = 0
  for (const entry of entries) {
    const destination = path.join(targetDir, entry.path)
    // Jaring pengaman terakhir: apa pun yang keluar dari folder tujuan ditolak.
    if (!path.resolve(destination).startsWith(path.resolve(targetDir) + path.sep)) {
      throw new Error(`Entri arsip keluar dari folder tujuan: ${entry.path}`)
    }
    if (entry.type === 'dir') {
      fs.mkdirSync(destination, { recursive: true })
    } else {
      fs.mkdirSync(path.dirname(destination), { recursive: true })
      fs.writeFileSync(destination, entry.data, { mode: entry.mode & 0o777 })
      files += 1
    }
  }
  return files
}

function totalBytes(entries) {
  return entries.reduce((sum, entry) => sum + (entry.type === 'file' ? entry.data.length : 0), 0)
}

export async function main(argv = process.argv.slice(2), { fetchImpl = fetch, log = console.log } = {}) {
  const options = parseArgs(argv)
  if (options.help) {
    log(HELP)
    return 0
  }

  const nodeProblem = checkNode()
  if (nodeProblem) {
    console.error(`\n${red('✗')} ${nodeProblem}\n`)
    return 1
  }

  const targetDir = path.resolve(options.dir ?? 'datapro-admin-panel')
  const targetProblem = validateTarget(targetDir, { force: options.force })
  if (targetProblem) {
    console.error(`\n${red('✗')} ${targetProblem}\n`)
    return 1
  }

  log(`\n${bold('DataPro Admin Panel')} ${dim('— pemasangan tanpa git clone')}\n`)

  const registry = resolveRegistry()
  const resolved = options.version ?? (await resolveLatestVersion({ fetchImpl, registry }))

  // `latest` bisa menunjuk placeholder staged publishing (0.0.0-stage) ketika
  // rilis asli masih menunggu `npm stage approve`. Jangan pernah memasang itu.
  const version = resolved && isPlaceholderVersion(resolved) ? null : resolved
  if (resolved && isPlaceholderVersion(resolved)) {
    log(
      `  ${yellow('!')} Registry hanya memuat placeholder "${resolved}" — rilis asli belum disetujui.`,
    )
    log(`  ${dim('     Pemilik paket perlu menjalankan: npm stage list → npm stage approve <id>')}`)
    if (options.version) {
      log(`  ${dim('     Mencoba sumber lain (tarball tag GitHub)…')}`)
    }
  }

  if (!version && !options.version) {
    console.error(
      `\n${red('✗')} Tidak bisa menentukan versi terbaru.\n` +
        `  Registry npm tidak terjangkau, atau paket "${APP_PACKAGE}" belum punya rilis asli\n` +
        `  (hanya placeholder staged publishing 0.0.0-stage).\n\n` +
        `  Pemilik paket: npm stage list ${APP_PACKAGE} → npm stage approve <id>\n` +
        `  Pengguna: tentukan versi yang sudah rilis, mis. --version 1.2.0\n`,
    )
    return 1
  }

  log(`  ${cyan('→')} Mengunduh DataPro v${version}…`)
  let downloaded
  try {
    downloaded = await downloadApp({ version, fetchImpl, registry, source: options.source })
  } catch (error) {
    console.error(`\n${red('✗')} ${error.message}\n`)
    console.error(
      '  Petunjuk: pastikan tag v' +
        version +
        ' ada di GitHub (git tag v' +
        version +
        ' && git push --tags),\n' +
        '  atau pakai --version <versi-rilis-lain> / --source github|npm.\n',
    )
    return 1
  }

  log(`  ${cyan('→')} Mengekstrak ke ${targetDir}…`)
  const entries = extractTarGz(downloaded.buffer)
  if (entries.length === 0) {
    console.error(`\n${red('✗')} Arsip tidak berisi berkas yang dikenali.\n`)
    return 1
  }
  const fileCount = writeEntries(entries, targetDir)
  log(
    `  ${green('✓')} ${fileCount} berkas (${(totalBytes(entries) / 1024 / 1024).toFixed(1)} MB) ` +
      `dari ${downloaded.source}`,
  )

  // npm membuang package-lock.json dari tarball; ambil dari tag rilis agar
  // instalasi deterministik (versi persis sama dengan yang diuji).
  const lockfile = await downloadLockfile({ version, fetchImpl })
  if (lockfile) {
    fs.writeFileSync(path.join(targetDir, 'package-lock.json'), lockfile)
    log(`  ${green('✓')} package-lock.json dari tag v${version} (versi dependensi terkunci)`)
  } else {
    log(`  ${dim(`↷ lockfile rilis tidak tersedia — npm install akan me-resolve ulang`)}`)
  }

  if (options.install) {
    log(`  ${cyan('→')} npm install…`)
    const install = spawnSync('npm', ['install', '--no-audit', '--no-fund'], {
      cwd: targetDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    if (install.status !== 0) {
      console.error(
        `\n${yellow('!')} npm install gagal (kode ${install.status}). ` +
          `Tidak masalah — "npm start" akan mencoba lagi dan memperbaiki sendiri.\n`,
      )
    } else {
      log(`  ${green('✓')} dependensi terpasang`)
    }
  } else {
    log(`  ${dim('↷ npm install dilewati (--skip-install)')}`)
  }

  const relative = path.relative(process.cwd(), targetDir) || '.'
  log(
    [
      '',
      `${green('✓')} DataPro v${version} siap di ${relative}`,
      '',
      '  Langkah berikutnya:',
      '',
      `    cd ${relative}`,
      `    npm start${options.install ? '' : '        # memasang dependensi, wizard, build, lalu menyala'}`,
      '',
      dim('  Buka alamat yang muncul di terminal (bawaan http://127.0.0.1:8080).'),
      dim('  Butuh bantuan? npm run doctor'),
      '',
    ].join('\n'),
  )
  return 0
}

/**
 * Apakah berkas ini dijalankan langsung?
 *
 * `npx` dan `npm i -g` menjalankan CLI lewat **symlink** di `node_modules/.bin`,
 * jadi `argv[1]` bukan path asli berkas ini. Tanpa `realpath`, perbandingan path
 * gagal, `main()` tidak pernah dipanggil, dan perintahnya keluar diam-diam
 * dengan kode 0 — bug yang sempat lolos sampai diuji lewat bin hasil install.
 */
export function isEntryPoint(argv1, moduleUrl) {
  if (!argv1) return false
  try {
    return fs.realpathSync(argv1) === fs.realpathSync(fileURLToPath(moduleUrl))
  } catch {
    return path.resolve(argv1) === fileURLToPath(moduleUrl)
  }
}

const isMain = isEntryPoint(process.argv[1], import.meta.url)
if (isMain) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`\n${red('✗')} ${error.message}\n`)
      process.exit(1)
    })
}
