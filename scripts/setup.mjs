#!/usr/bin/env node
/**
 * Wizard penyiapan pertama (mirip `laravel new` / `npm create`).
 *
 * Dijalankan otomatis oleh `npm start` bila `datapro.config.json` belum ada,
 * atau manual: `npm run setup`.
 *
 * Tanpa dependensi: hanya `node:*` supaya bisa jalan sebelum `npm install`
 * selesai sekalipun.
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

export const DEFAULT_ANSWERS = {
  host: '127.0.0.1',
  port: 8080,
  username: 'root',
  password: '',
  storageDir: './storage',
  sessionTtlSeconds: 43_200,
}

const COLOR = process.env.NO_COLOR === undefined && process.stdout.isTTY
const paint = (code, text) => (COLOR ? `\u001b[${code}m${text}\u001b[0m` : text)
const bold = (text) => paint('1', text)
const dim = (text) => paint('2', text)
const green = (text) => paint('32', text)
const cyan = (text) => paint('36', text)
const yellow = (text) => paint('33', text)

/** 64 karakter heksadesimal — memenuhi syarat `blowfishSecret`. */
export function generateSecret() {
  return crypto.randomBytes(32).toString('hex')
}

/** Susun isi `datapro.config.json` dari jawaban wizard. */
export function buildConfig(answers) {
  const password = answers.password ?? ''
  return {
    auth: {
      blowfishSecret: answers.blowfishSecret ?? generateSecret(),
      username: answers.username || DEFAULT_ANSWERS.username,
      password,
      encryptedPassword: false,
      // Kalau password diisi, login tanpa password harus ditolak.
      allowNoPassword: password.length === 0,
      sessionTtlSeconds: answers.sessionTtlSeconds ?? DEFAULT_ANSWERS.sessionTtlSeconds,
    },
    server: {
      host: answers.host || DEFAULT_ANSWERS.host,
      port: Number(answers.port ?? DEFAULT_ANSWERS.port),
    },
    storage: {
      dir: answers.storageDir || DEFAULT_ANSWERS.storageDir,
    },
  }
}

export function validatePort(value) {
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return 'Port harus angka 1-65535.'
  }
  return null
}

export function validatePassword(value) {
  if (value.length < 8) return 'Password minimal 8 karakter.'
  return null
}

function parseArgs(argv) {
  const options = {
    yes: false,
    force: false,
    interactive: process.stdin.isTTY && process.stdout.isTTY,
    answers: {},
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => argv[(i += 1)]
    if (arg === '--yes' || arg === '-y') options.yes = true
    else if (arg === '--force' || arg === '--reset') options.force = true
    else if (arg === '--no-interactive') options.interactive = false
    else if (arg === '--interactive') options.interactive = true
    else if (arg === '--port') options.answers.port = Number(next())
    else if (arg === '--host') options.answers.host = next()
    else if (arg === '--username' || arg === '-u') options.answers.username = next()
    else if (arg === '--password' || arg === '-p') options.answers.password = next()
    else if (arg === '--no-password') options.answers.password = ''
    else if (arg === '--storage') options.answers.storageDir = next()
    else if (arg === '--config') process.env.DATAPRO_CONFIG_PATH = next()
    else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Pemakaian: node scripts/setup.mjs [opsi]',
          '',
          '  -y, --yes           pakai nilai bawaan, tanpa pertanyaan',
          '      --force         timpa datapro.config.json yang sudah ada',
          '      --port <n>      port server (bawaan 8080)',
          '      --host <host>   alamat bind (bawaan 127.0.0.1, pakai 0.0.0.0 untuk LAN)',
          '  -u, --username      username admin (bawaan root)',
          '  -p, --password      password admin (kosong = mode tanpa password)',
          '      --no-password   paksa mode tanpa password',
          '      --storage <dir> folder penyimpanan (bawaan ./storage)',
          '      --config <path> lokasi datapro.config.json',
          '',
        ].join('\n'),
      )
      process.exit(0)
    }
  }

  return options
}

/**
 * Output proxy: bisa "dibisukan" agar karakter password tidak terlihat.
 * Dipakai sebagai `output` readline sehingga tetap satu instance saja.
 */
function createMuteOutput() {
  let muted = false
  return {
    stream: {
      write(chunk, encoding, callback) {
        if (!muted) process.stdout.write(chunk, encoding)
        if (typeof callback === 'function') callback()
        return true
      },
      isTTY: Boolean(process.stdout.isTTY),
      columns: process.stdout.columns ?? 80,
      rows: process.stdout.rows ?? 24,
      on() {},
      off() {},
      once() {},
      removeListener() {},
    },
    mute() {
      muted = true
    },
    unmute() {
      muted = false
    },
  }
}

/**
 * Pembaca baris berbasis antrean.
 *
 * `readline.question()` tidak bisa dipakai untuk input non-TTY yang di-pipe
 * (`printf '...' | npm run setup`): readline memancarkan semua baris sekaligus,
 * sehingga jawaban untuk pertanyaan ke-2 dan seterusnya hilang. Di sini setiap
 * baris disimpan di antrean dan dibagikan sesuai urutan permintaan.
 */
function createPrompter(rl, mute) {
  const queue = []
  const waiters = []
  let closed = false

  rl.on('line', (line) => {
    if (waiters.length > 0) waiters.shift()(line)
    else queue.push(line)
  })
  rl.on('close', () => {
    closed = true
    while (waiters.length > 0) waiters.shift()(null)
  })

  function read(question, hidden = false) {
    process.stdout.write(hidden ? `${cyan('?')} ${question}` : question)
    if (hidden) mute.mute()
    const finish = (line) => {
      if (hidden) {
        mute.unmute()
        process.stdout.write('\n')
      }
      return line
    }

    if (queue.length > 0) return Promise.resolve(finish(queue.shift()))
    if (closed) return Promise.resolve(finish(''))
    return new Promise((resolve) => {
      waiters.push((line) => resolve(finish(line ?? '')))
    })
  }

  return {
    async ask(question, defaultValue) {
      const suffix = defaultValue ? dim(` [${defaultValue}]`) : ''
      const answer = (await read(`${cyan('?')} ${question}${suffix} `)).trim()
      return answer === '' ? defaultValue : answer
    },
    async askYesNo(question, defaultYes = false) {
      const hint = defaultYes ? 'Y/n' : 'y/N'
      const answer = (await read(`${cyan('?')} ${question} ${dim(`(${hint})`)} `))
        .trim()
        .toLowerCase()
      if (answer === '') return defaultYes
      return answer === 'y' || answer === 'ya' || answer === 'yes'
    },
    askHidden(question) {
      return read(question, true)
    },
    close() {
      rl.close()
    },
  }
}

async function interactiveAnswers(prompter, base) {
  const answers = { ...base }

  console.log(bold('\n1/4  Server'))
  const wantsLan = await prompter.askYesNo('Bisa diakses dari perangkat lain di jaringan ini?', false)
  answers.host = wantsLan ? '0.0.0.0' : '127.0.0.1'

  let port = await prompter.ask('Port server', String(answers.port ?? DEFAULT_ANSWERS.port))
  while (validatePort(port)) {
    console.log(yellow(`  ${validatePort(port)}`))
    port = await prompter.ask('Port server', String(DEFAULT_ANSWERS.port))
  }
  answers.port = Number(port)

  console.log(bold('\n2/4  Akun admin'))
  answers.username = await prompter.ask('Username admin', answers.username ?? DEFAULT_ANSWERS.username)
  const withPassword = await prompter.askYesNo('Pakai password untuk login?', false)

  if (withPassword) {
    for (;;) {
      const password = await prompter.askHidden('Password admin (min. 8 karakter): ')
      const problem = validatePassword(password)
      if (problem) {
        console.log(yellow(`  ${problem}`))
        continue
      }
      const confirm = await prompter.askHidden('Ulangi password: ')
      if (confirm !== password) {
        console.log(yellow('  Password tidak sama — ulangi.'))
        continue
      }
      answers.password = password
      break
    }
  } else {
    answers.password = ''
    console.log(
      dim('  Mode tanpa password: cukup klik Login. Cocok untuk pemakaian lokal.') +
        (wantsLan
          ? yellow('\n  Perhatian: alamat LAN tanpa password berarti siapa pun di jaringan bisa masuk.')
          : ''),
    )
  }

  console.log(bold('\n3/4  Penyimpanan'))
  answers.storageDir = await prompter.ask(
    'Folder penyimpanan',
    answers.storageDir ?? DEFAULT_ANSWERS.storageDir,
  )

  console.log(bold('\n4/4  Selesai'))
  return answers
}

/**
 * Jalankan wizard. Mengembalikan `{ written, configPath, config }`.
 */
export async function runSetup(argv = process.argv.slice(2), repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const options = parseArgs(argv)
  const configPath = process.env.DATAPRO_CONFIG_PATH
    ? path.resolve(process.env.DATAPRO_CONFIG_PATH)
    : path.join(repoRoot, 'datapro.config.json')

  if (fs.existsSync(configPath) && !options.force) {
    console.log(`${green('✓')} Konfigurasi sudah ada: ${dim(path.relative(repoRoot, configPath))}`)
    console.log(dim('  Jalankan "npm run setup -- --force" untuk menyusun ulang.'))
    return { written: false, configPath, config: JSON.parse(fs.readFileSync(configPath, 'utf8')) }
  }

  console.log(bold('\nDataPro — penyiapan awal'))
  console.log(dim('Jawab pertanyaan berikut (Enter = nilai bawaan).\n'))

  let answers = {
    ...DEFAULT_ANSWERS,
    // Docker/systemd bisa menetapkan alamat lewat environment.
    host: process.env.DATAPRO_HOST ?? DEFAULT_ANSWERS.host,
    port: Number(process.env.DATAPRO_PORT ?? DEFAULT_ANSWERS.port),
    username: process.env.DATAPRO_ADMIN_USERNAME ?? DEFAULT_ANSWERS.username,
    password: process.env.DATAPRO_ADMIN_PASSWORD ?? DEFAULT_ANSWERS.password,
    ...options.answers,
  }

  if (options.interactive && !options.yes) {
    const mute = createMuteOutput()
    const rl = readline.createInterface({ input: process.stdin, output: mute.stream })
    const prompter = createPrompter(rl, mute)
    try {
      answers = await interactiveAnswers(prompter, answers)
    } finally {
      prompter.close()
    }
  } else {
    console.log(dim('  Mode non-interaktif: memakai nilai bawaan/argumen.\n'))
  }

  const config = buildConfig(answers)
  fs.mkdirSync(path.dirname(configPath), { recursive: true })
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 })
  try {
    fs.chmodSync(configPath, 0o600)
  } catch {
    // Windows tidak mendukung chmod; abaikan.
  }

  const storageDir = path.resolve(repoRoot, config.storage.dir)
  let storageReady = true
  try {
    for (const sub of ['backups', 'cache', 'config', 'connections', 'exports', 'metadata', 'plugin-data', 'sqlite', 'temporary']) {
      fs.mkdirSync(path.join(storageDir, sub), { recursive: true })
    }
  } catch (error) {
    storageReady = false
    console.log(
      `\n${yellow('!')} Folder penyimpanan "${config.storage.dir}" tidak bisa dibuat: ${error.message}` +
        '\n  Ubah "storage.dir" di datapro.config.json ke folder yang bisa ditulis, mis. "./storage".',
    )
  }

  console.log(`\n${green('✓')} Konfigurasi ditulis: ${dim(path.relative(repoRoot, configPath))}`)
  if (storageReady) {
    console.log(`  ${green('✓')} Folder penyimpanan siap: ${dim(path.relative(repoRoot, storageDir))}`)
  }
  console.log(`  ${green('✓')} Secret 64-hex dibuat otomatis: ${dim(`${config.auth.blowfishSecret.slice(0, 8)}…`)}`)
  console.log(`  ${green('✓')} Admin: ${bold(config.auth.username)} ${dim(
    config.auth.password ? '(dengan password)' : '(tanpa password)',
  )}`)
  if (config.server.host === '0.0.0.0') {
    console.log(`  ${yellow('!')} Server terbuka ke jaringan lokal — pastikan password aktif.`)
  }
  console.log()

  return { written: true, configPath, config }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  runSetup().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
