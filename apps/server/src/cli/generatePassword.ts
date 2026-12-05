import fs from 'node:fs'
import { stdin as input, stdout as output } from 'node:process'
import readline from 'node:readline/promises'
import {
  generateBlowfishSecret,
  hashPassword,
  isValidBlowfishSecret,
} from '@datapro/security'
import {
  loadRuntimeConfig,
  resolveConfigPath,
  writeRuntimeConfig,
  type RuntimeConfig,
} from '../config/authConfig.js'

interface CliArgs {
  password?: string
  username?: string
  secretOnly: boolean
  noWrite: boolean
  plain: boolean
}

function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = {
    secretOnly: false,
    noWrite: false,
    plain: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--secret-only' || arg === '--secret') {
      result.secretOnly = true
    } else if (arg === '--no-write') {
      result.noWrite = true
    } else if (arg === '--plain') {
      result.plain = true
    } else if (arg === '--password' || arg === '-p') {
      result.password = argv[i + 1] ?? ''
      i += 1
    } else if (arg.startsWith('--password=')) {
      result.password = arg.slice('--password='.length)
    } else if (arg === '--username' || arg === '-u') {
      result.username = argv[i + 1] ?? ''
      i += 1
    } else if (arg.startsWith('--username=')) {
      result.username = arg.slice('--username='.length)
    }
  }

  return result
}

function loadOrBootstrapConfig(configPath: string): RuntimeConfig {
  if (fs.existsSync(configPath)) {
    try {
      return loadRuntimeConfig(configPath)
    } catch {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<RuntimeConfig>
      const existingSecret = raw.auth?.blowfishSecret ?? ''
      return {
        auth: {
          blowfishSecret: isValidBlowfishSecret(existingSecret)
            ? existingSecret
            : generateBlowfishSecret(),
          username: raw.auth?.username || 'root',
          password: raw.auth?.password ?? '',
          encryptedPassword: Boolean(raw.auth?.encryptedPassword),
          allowNoPassword:
            raw.auth?.allowNoPassword === undefined
              ? true
              : Boolean(raw.auth.allowNoPassword),
          sessionTtlSeconds: raw.auth?.sessionTtlSeconds ?? 43_200,
        },
        server: {
          host: raw.server?.host || '127.0.0.1',
          port: raw.server?.port || 8080,
        },
        storage: {
          dir: raw.storage?.dir || './storage',
        },
      }
    }
  }

  return {
    auth: {
      blowfishSecret: generateBlowfishSecret(),
      username: 'root',
      password: '',
      encryptedPassword: false,
      allowNoPassword: true,
      sessionTtlSeconds: 43_200,
    },
    server: {
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      dir: './storage',
    },
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const configPath = resolveConfigPath()
  const config = loadOrBootstrapConfig(configPath)

  if (args.secretOnly) {
    const newSecret = generateBlowfishSecret()
    config.auth.blowfishSecret = newSecret
    if (!args.noWrite) {
      writeRuntimeConfig(config, configPath)
    }
    console.log('\n[DataPro] Blowfish Secret 64-karakter baru berhasil dibuat:')
    console.log(newSecret)
    if (!args.noWrite) {
      console.log(`Disimpan ke: ${configPath}\n`)
    }
    return
  }

  let username = args.username?.trim() || config.auth.username
  let plainPassword = args.password
  let useEncrypted = !args.plain

  if (plainPassword === undefined) {
    const rl = readline.createInterface({ input, output })
    try {
      const userAnswer = await rl.question(
        `Username admin [${config.auth.username}]: `,
      )
      if (userAnswer.trim()) {
        username = userAnswer.trim()
      }

      plainPassword = await rl.question('Masukkan password baru: ')

      const encryptAnswer = await rl.question(
        'Enkripsi password dengan scrypt (recommended)? [Y/n]: ',
      )
      if (encryptAnswer.trim().toLowerCase() === 'n') {
        useEncrypted = false
      }
    } finally {
      rl.close()
    }
  }

  if (!plainPassword || plainPassword.length === 0) {
    console.error('\n[Error] Password tidak boleh kosong untuk generator ini.')
    console.error(
      'Jika ingin login tanpa password (root tanpa password), set "allowNoPassword": true di datapro.config.json.\n',
    )
    process.exit(1)
  }

  const finalPassword = useEncrypted
    ? hashPassword(plainPassword)
    : plainPassword

  console.log('\n[DataPro] Hasil Generate Password:')
  console.log(`Username          : ${username}`)
  console.log(`encryptedPassword : ${useEncrypted}`)
  console.log(`Password Value    : ${finalPassword}`)

  if (!isValidBlowfishSecret(config.auth.blowfishSecret)) {
    config.auth.blowfishSecret = generateBlowfishSecret()
    console.log(
      `blowfishSecret    : ${config.auth.blowfishSecret} (baru dibuat 64 karakter)`,
    )
  }

  if (!args.noWrite) {
    config.auth.username = username
    config.auth.password = finalPassword
    config.auth.encryptedPassword = useEncrypted
    config.auth.allowNoPassword = false
    writeRuntimeConfig(config, configPath)
    console.log(
      `\nKonfigurasi diperbarui di: ${configPath} (allowNoPassword otomatis diset false).\n`,
    )
  } else {
    console.log(
      '\n(--no-write aktif: salin nilai di atas ke datapro.config.json secara manual)\n',
    )
  }
}

void main()
