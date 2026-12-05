import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { resolveConfigPath, type RuntimeConfig } from '../config/authConfig.js'

export const appSettingsSchema = z.object({
  displayName: z.string().trim().max(64).default(''),
  workspaceTitle: z.string().trim().max(80).default('DataPro Workspace'),
  theme: z.enum(['system', 'dark', 'light']).default('system'),
  queryTimeoutMs: z.number().int().min(5000).max(300_000).default(30_000),
  maxResultRows: z.number().int().min(50).max(10_000).default(500),
  defaultPageSize: z.number().int().min(10).max(500).default(50),
  confirmDestructiveSql: z.boolean().default(true),
  showExecutionMetrics: z.boolean().default(true),
  compactMode: z.boolean().default(false),
})

export type PersistedAppSettings = z.infer<typeof appSettingsSchema>

export interface AppSettingsResponse extends PersistedAppSettings {
  storagePath: string
  serverHost: string
  serverPort: number
}

export const DEFAULT_APP_SETTINGS: PersistedAppSettings = appSettingsSchema.parse(
  {},
)

export function resolveStorageDir(config: RuntimeConfig): string {
  const configDir = path.dirname(resolveConfigPath())
  const configuredDir = config.storage?.dir || './storage'
  return path.isAbsolute(configuredDir)
    ? configuredDir
    : path.resolve(configDir, configuredDir)
}

export function getSettingsFilePath(config: RuntimeConfig): string {
  return path.join(resolveStorageDir(config), 'settings.json')
}

export function readPersistedSettings(
  config: RuntimeConfig,
): PersistedAppSettings {
  const filePath = getSettingsFilePath(config)
  if (!fs.existsSync(filePath)) {
    return { ...DEFAULT_APP_SETTINGS }
  }

  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
    const parsed = appSettingsSchema.safeParse(raw)
    return parsed.success ? parsed.data : { ...DEFAULT_APP_SETTINGS }
  } catch {
    return { ...DEFAULT_APP_SETTINGS }
  }
}

export function writePersistedSettings(
  config: RuntimeConfig,
  nextPartial: Partial<PersistedAppSettings>,
): PersistedAppSettings {
  const current = readPersistedSettings(config)
  const merged = appSettingsSchema.parse({
    ...current,
    ...nextPartial,
  })
  const filePath = getSettingsFilePath(config)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8')
  return merged
}

export function buildSettingsResponse(
  config: RuntimeConfig,
  settings = readPersistedSettings(config),
): AppSettingsResponse {
  return {
    ...settings,
    storagePath: config.storage?.dir || './storage',
    serverHost: config.server.host,
    serverPort: config.server.port,
  }
}
