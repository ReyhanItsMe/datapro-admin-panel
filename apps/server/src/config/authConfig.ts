import fs from 'node:fs'
import path from 'node:path'
import { generateBlowfishSecret, isValidBlowfishSecret } from '@datapro/security'
import { z } from 'zod'

export const runtimeConfigSchema = z.object({
  auth: z.object({
    blowfishSecret: z
      .string()
      .trim()
      .refine(isValidBlowfishSecret, {
        message:
          'auth.blowfishSecret wajib minimal 64 karakter (mirip blowfish_secret). Jalankan "npm run generate:secret" untuk membuat otomatis.',
      }),
    username: z.string().trim().min(1).max(64).default('root'),
    password: z.string().max(512).default(''),
    encryptedPassword: z.boolean().default(false),
    allowNoPassword: z.boolean().default(true),
    sessionTtlSeconds: z.number().int().min(60).max(2_592_000).default(43_200),
  }),
  server: z
    .object({
      host: z.string().trim().min(1).default('127.0.0.1'),
      port: z.number().int().min(1).max(65535).default(8080),
    })
    .default({ host: '127.0.0.1', port: 8080 }),
  storage: z
    .object({
      dir: z.string().trim().min(1).default('./storage'),
    })
    .default({ dir: './storage' }),
})

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>

const CONFIG_FILENAME = 'datapro.config.json'

export function resolveConfigPath(): string {
  if (process.env.DATAPRO_CONFIG_PATH) {
    return path.resolve(process.env.DATAPRO_CONFIG_PATH)
  }

  let current = process.cwd()
  for (let i = 0; i < 5; i += 1) {
    const candidate = path.join(current, CONFIG_FILENAME)
    if (fs.existsSync(candidate)) {
      return candidate
    }
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }

  // Fallback ke root monorepo bila dijalankan dari apps/server sebelum file dibuat
  const workspaceRootCandidate = path.resolve(process.cwd(), '../..', CONFIG_FILENAME)
  if (fs.existsSync(path.resolve(process.cwd(), '../../datapro.config.example.json'))) {
    return workspaceRootCandidate
  }

  return path.resolve(process.cwd(), CONFIG_FILENAME)
}

function parseBooleanEnv(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined
  if (value.toLowerCase() === 'true' || value === '1') return true
  if (value.toLowerCase() === 'false' || value === '0') return false
  return undefined
}

function createInitialConfig(): RuntimeConfig {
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

export function loadRuntimeConfig(configPath = resolveConfigPath()): RuntimeConfig {
  if (!fs.existsSync(configPath)) {
    const initial = createInitialConfig()
    writeRuntimeConfig(initial, configPath)
  }

  const rawText = fs.readFileSync(configPath, 'utf8')
  const parsedJson = JSON.parse(rawText) as {
    auth?: Record<string, unknown>
    server?: Record<string, unknown>
    storage?: Record<string, unknown>
  }

  const authInput = { ...(parsedJson.auth ?? {}) }
  const serverInput = { ...(parsedJson.server ?? {}) }
  const storageInput = { ...(parsedJson.storage ?? {}) }

  if (process.env.DATAPRO_BLOWFISH_SECRET !== undefined) {
    authInput.blowfishSecret = process.env.DATAPRO_BLOWFISH_SECRET
  }
  if (process.env.DATAPRO_AUTH_USERNAME !== undefined) {
    authInput.username = process.env.DATAPRO_AUTH_USERNAME
  }
  if (process.env.DATAPRO_AUTH_PASSWORD !== undefined) {
    authInput.password = process.env.DATAPRO_AUTH_PASSWORD
  }
  const envEncrypted = parseBooleanEnv(process.env.DATAPRO_ENCRYPTED_PASSWORD)
  if (envEncrypted !== undefined) {
    authInput.encryptedPassword = envEncrypted
  }
  const envNoPass = parseBooleanEnv(process.env.DATAPRO_ALLOW_NO_PASSWORD)
  if (envNoPass !== undefined) {
    authInput.allowNoPassword = envNoPass
  }

  if (process.env.DATAPRO_HOST !== undefined) {
    serverInput.host = process.env.DATAPRO_HOST
  }
  if (process.env.DATAPRO_PORT !== undefined) {
    serverInput.port = Number(process.env.DATAPRO_PORT)
  }
  if (process.env.DATAPRO_STORAGE_DIR !== undefined) {
    storageInput.dir = process.env.DATAPRO_STORAGE_DIR
  }

  const validated = runtimeConfigSchema.safeParse({
    auth: authInput,
    server: serverInput,
    storage: storageInput,
  })

  if (!validated.success) {
    const firstIssue = validated.error.issues[0]
    throw new Error(
      `Konfigurasi datapro.config.json tidak valid (${firstIssue?.path.join('.') || 'root'}): ${firstIssue?.message ?? 'format salah'}`,
    )
  }

  return validated.data
}

export function writeRuntimeConfig(
  config: RuntimeConfig,
  configPath = resolveConfigPath(),
): void {
  const validated = runtimeConfigSchema.parse(config)
  fs.writeFileSync(configPath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8')
}
