#!/usr/bin/env node
/**
 * Satu perintah untuk semua: `npm start`.
 *
 * Urutan otomatis (semua idempoten):
 *   1. cek versi Node (minimal 20.19, disarankan 22 LTS)
 *   2. `npm install` bila `node_modules` belum ada / lockfile lebih baru
 *   3. wizard penyiapan bila `datapro.config.json` belum ada
 *   4. `npm run build` bila hasil build belum ada atau sumber lebih baru
 *   5. jalankan server (UI + API di satu port)
 *
 * Opsi:
 *   --yes / -y      penyiapan non-interaktif (nilai bawaan)
 *   --no-install    lewati langkah npm install
 *   --no-build      lewati langkah build
 *   --force-build   build ulang tanpa cek umur berkas
 *   --port <n>      timpa port dari konfigurasi
 *   --host <host>   timpa host dari konfigurasi
 */

import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runSetup } from './setup.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIN_NODE = [20, 19, 0]

const COLOR = process.env.NO_COLOR === undefined && process.stdout.isTTY
const bold = (text) => (COLOR ? `\u001b[1m${text}\u001b[0m` : text)
const dim = (text) => (COLOR ? `\u001b[2m${text}\u001b[0m` : text)
const green = (text) => (COLOR ? `\u001b[32m${text}\u001b[0m` : text)
const red = (text) => (COLOR ? `\u001b[31m${text}\u001b[0m` : text)
const yellow = (text) => (COLOR ? `\u001b[33m${text}\u001b[0m` : text)

const step = (index, total, message) => console.log(`${bold(`[${index}/${total}]`)} ${message}`)
const ok = (message) => console.log(`      ${green('✓')} ${message}`)
const skip = (message) => console.log(`      ${dim(`↷ ${message}`)}`)

function parseArgs(argv) {
  const options = { yes: false, install: true, build: true, forceBuild: false, env: {} }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => argv[(i += 1)]
    if (arg === '--yes' || arg === '-y') options.yes = true
    else if (arg === '--no-install') options.install = false
    else if (arg === '--no-build') options.build = false
    else if (arg === '--force-build') options.forceBuild = true
    else if (arg === '--port') options.env.DATAPRO_PORT = next()
    else if (arg === '--host') options.env.DATAPRO_HOST = next()
    else if (arg === '--help' || arg === '-h') {
      console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0])
      process.exit(0)
    }
  }
  return options
}

function checkNodeVersion() {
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
  ok(`Node.js ${process.versions.node}`)
}

function runCommand(command, args, label) {
  console.log(dim(`      $ ${command} ${args.join(' ')}`))
  const result = spawnSync(command, args, { cwd: REPO_ROOT, stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) {
    console.error(`\n${red('✗')} ${label} gagal (kode ${result.status}).`)
    process.exit(result.status ?? 1)
  }
}

function needsInstall() {
  const nodeModules = path.join(REPO_ROOT, 'node_modules')
  if (!fs.existsSync(nodeModules)) return 'node_modules belum ada'
  const stampFile = path.join(nodeModules, '.package-lock.json')
  const lockFile = path.join(REPO_ROOT, 'package-lock.json')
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

function needsBuild() {
  const serverEntry = path.join(REPO_ROOT, 'apps', 'server', 'dist', 'index.js')
  const webEntry = path.join(REPO_ROOT, 'apps', 'web', 'dist', 'index.html')
  if (!fs.existsSync(serverEntry)) return 'hasil build server belum ada'
  if (!fs.existsSync(webEntry)) return 'hasil build web belum ada'

  const newestSource = Math.max(
    newestMtime(path.join(REPO_ROOT, 'apps', 'server', 'src'), ['.ts']),
    newestMtime(path.join(REPO_ROOT, 'apps', 'web', 'src'), ['.ts', '.tsx', '.css']),
    newestMtime(path.join(REPO_ROOT, 'packages'), ['.ts', '.json']),
  )
  const oldestBuild = Math.min(fs.statSync(serverEntry).mtimeMs, fs.statSync(webEntry).mtimeMs)
  if (newestSource > oldestBuild) return 'kode sumber lebih baru dari hasil build'
  return null
}

function readConfig() {
  const configPath = process.env.DATAPRO_CONFIG_PATH
    ? path.resolve(process.env.DATAPRO_CONFIG_PATH)
    : path.join(REPO_ROOT, 'datapro.config.json')
  if (!fs.existsSync(configPath)) return { configPath, config: null }
  try {
    return { configPath, config: JSON.parse(fs.readFileSync(configPath, 'utf8')) }
  } catch (error) {
    console.error(`\n${red('✗')} datapro.config.json tidak bisa dibaca: ${error.message}`)
    process.exit(1)
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const total = 5

  console.log(bold('\nDataPro Admin Panel — mulai\n'))

  step(1, total, 'Memeriksa lingkungan')
  checkNodeVersion()

  step(2, total, 'Dependensi')
  if (!options.install) {
    skip('dilewati (--no-install)')
  } else {
    const reason = needsInstall()
    if (reason) {
      console.log(`      ${yellow('→')} ${reason}, menjalankan npm install…`)
      runCommand('npm', ['install', '--no-audit', '--no-fund'], 'npm install')
      ok('dependensi terpasang')
    } else {
      skip('node_modules sudah mutakhir')
    }
  }

  step(3, total, 'Konfigurasi')
  const existing = readConfig()
  if (existing.config) {
    skip(`datapro.config.json sudah ada (${existing.config.auth?.username ?? 'root'})`)
  } else {
    await runSetup([...(options.yes ? ['--yes'] : []), ...(process.stdin.isTTY ? [] : ['--no-interactive'])], REPO_ROOT)
  }

  step(4, total, 'Build')
  if (!options.build) {
    skip('dilewati (--no-build)')
  } else {
    const reason = options.forceBuild ? 'diminta --force-build' : needsBuild()
    if (reason) {
      console.log(`      ${yellow('→')} ${reason}, membangun…`)
      runCommand('npm', ['run', 'build'], 'npm run build')
      ok('build selesai')
    } else {
      skip('hasil build sudah mutakhir')
    }
  }

  step(5, total, 'Menjalankan server')
  const { config } = readConfig()
  const host = options.env.DATAPRO_HOST ?? config?.server?.host ?? '127.0.0.1'
  const port = options.env.DATAPRO_PORT ?? String(config?.server?.port ?? 8080)
  const displayHost = host === '0.0.0.0' ? 'localhost' : host

  console.log(`\n${green('✓')} DataPro siap: ${bold(`http://${displayHost}:${port}`)}`)
  console.log(dim(`  Login sebagai "${config?.auth?.username ?? 'root'}"${
    config?.auth?.password ? ' (password dari konfigurasi)' : ' (tanpa password)'
  }`))
  if (host === '0.0.0.0') {
    console.log(yellow('  Terbuka di jaringan lokal (0.0.0.0).'))
  }
  console.log(dim('  Tekan Ctrl+C untuk berhenti.\n'))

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

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
