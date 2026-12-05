import fs from 'node:fs'
import path from 'node:path'
import { resolveConfigPath, type RuntimeConfig } from '../config/authConfig.js'
import { monitoringService } from './monitoringService.js'
import { resolveStorageDir } from './settingsService.js'

export interface PluginManifestRecord {
  id: string
  name: string
  version: string
  description: string
  permissions: string[]
  compatible: boolean
  enabled: boolean
  source: 'builtin' | 'official' | 'community' | 'custom'
  pluginDir?: string
  widget?: string
  tracksDir?: string
}

export interface RegisterPluginInput {
  id: string
  name: string
  version: string
  description: string
  permissions: string[]
}

const DEFAULT_BUILTIN_PLUGINS: PluginManifestRecord[] = [
  {
    id: 'sql-formatter',
    name: 'SQL Dialect Formatter',
    version: '1.0.0',
    description:
      'Merapikan keyword dan indentasi SQL untuk dialek PostgreSQL, MySQL, MariaDB, dan SQLite.',
    permissions: ['editor:format'],
    compatible: true,
    enabled: true,
    source: 'builtin',
  },
  {
    id: 'schema-inspector',
    name: 'Schema & Index Inspector',
    version: '1.0.0',
    description:
      'Inspeksi relasi foreign key, indeks, serta estimasi ukuran tabel secara langsung.',
    permissions: ['metadata:read'],
    compatible: true,
    enabled: true,
    source: 'builtin',
  },
  {
    id: 'query-audit-logger',
    name: 'Query & Event Audit Log',
    version: '1.0.0',
    description:
      'Mencatat log operasional koneksi, backup, restore, dan error ke modul Monitoring.',
    permissions: ['monitoring:write'],
    compatible: true,
    enabled: true,
    source: 'builtin',
  },
  {
    id: 'nosql-bridge',
    name: 'NoSQL MQL & Redis CLI Bridge',
    version: '1.0.0',
    description:
      'Menyediakan penerjemahan grid & CRUD untuk MongoDB BSON dan Redis Keyspace.',
    permissions: ['adapter:nosql'],
    compatible: true,
    enabled: true,
    source: 'builtin',
  },
]

export class PluginService {
  private getPluginsFile(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'plugins.json')
  }

  private parseManifestFile(
    manifestPath: string,
    folder: 'official' | 'community',
    pluginDir: string,
  ): PluginManifestRecord | null {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(manifestPath, 'utf8'),
      ) as Partial<PluginManifestRecord>
      if (!parsed.id || !parsed.name || !parsed.version) return null
      return {
        id: String(parsed.id),
        name: String(parsed.name),
        version: String(parsed.version),
        description: String(parsed.description ?? ''),
        permissions: Array.isArray(parsed.permissions)
          ? parsed.permissions.map(String)
          : [],
        compatible: parsed.compatible !== false,
        enabled: parsed.enabled !== false,
        source: folder,
        pluginDir,
        ...(typeof parsed.widget === 'string' ? { widget: parsed.widget } : {}),
        ...(typeof parsed.tracksDir === 'string'
          ? { tracksDir: parsed.tracksDir }
          : {}),
      }
    } catch {
      return null
    }
  }

  private scanDiskPlugins(): PluginManifestRecord[] {
    const rootDir = path.dirname(resolveConfigPath())
    const results: PluginManifestRecord[] = []
    const seenIds = new Set<string>()

    for (const folder of ['official', 'community'] as const) {
      const dir = path.join(rootDir, 'plugins', folder)
      if (!fs.existsSync(dir)) continue
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true })
        entries.sort((a, b) => a.name.localeCompare(b.name))

        // 1. Scan 1-folder-per-plugin: plugins/<folder>/<plugin-name>/(plugin.json | manifest.json)
        for (const entry of entries) {
          if (!entry.isDirectory()) continue
          const subDir = path.join(dir, entry.name)
          const manifestFile = ['plugin.json', 'manifest.json']
            .map((candidate) => path.join(subDir, candidate))
            .find((candidatePath) => fs.existsSync(candidatePath))
          if (!manifestFile) continue

          const record = this.parseManifestFile(
            manifestFile,
            folder,
            `plugins/${folder}/${entry.name}`,
          )
          if (record && !seenIds.has(record.id)) {
            seenIds.add(record.id)
            results.push(record)
          }
        }

        // 2. Fallback for any legacy standalone *.json manifest
        for (const entry of entries) {
          if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.json')) {
            continue
          }
          const record = this.parseManifestFile(
            path.join(dir, entry.name),
            folder,
            `plugins/${folder}`,
          )
          if (record && !seenIds.has(record.id)) {
            seenIds.add(record.id)
            results.push(record)
          }
        }
      } catch {
        // Ignore directory read error
      }
    }
    return results
  }

  private readState(config: RuntimeConfig): PluginManifestRecord[] {
    const filePath = this.getPluginsFile(config)
    const diskPlugins = this.scanDiskPlugins()
    const baseList: PluginManifestRecord[] = [
      ...DEFAULT_BUILTIN_PLUGINS.map((p) => ({ ...p })),
      ...diskPlugins,
    ]
    if (!fs.existsSync(filePath)) {
      return baseList
    }
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
      if (!Array.isArray(raw)) {
        return baseList
      }
      const stored = raw as PluginManifestRecord[]
      const merged: PluginManifestRecord[] = baseList.map((base) => {
        const saved = stored.find((s) => s.id === base.id)
        return saved ? { ...base, enabled: Boolean(saved.enabled) } : { ...base }
      })
      for (const item of stored) {
        if (!merged.some((m) => m.id === item.id)) {
          merged.push({ ...item, source: 'custom' })
        }
      }
      return merged
    } catch {
      return baseList
    }
  }

  private writeState(
    config: RuntimeConfig,
    plugins: PluginManifestRecord[],
  ): void {
    const filePath = this.getPluginsFile(config)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, `${JSON.stringify(plugins, null, 2)}\n`, 'utf8')
  }

  list(config: RuntimeConfig): PluginManifestRecord[] {
    return this.readState(config)
  }

  toggle(
    config: RuntimeConfig,
    pluginId: string,
    enabled: boolean,
  ): PluginManifestRecord | null {
    const plugins = this.readState(config)
    const idx = plugins.findIndex((p) => p.id === pluginId)
    if (idx === -1) return null

    const updated = { ...plugins[idx], enabled }
    plugins[idx] = updated
    this.writeState(config, plugins)
    monitoringService.recordLog(
      'info',
      'plugins',
      `Plugin "${updated.name}" ${enabled ? 'diaktifkan' : 'dinonaktifkan'}.`,
    )
    return updated
  }

  register(
    config: RuntimeConfig,
    input: RegisterPluginInput,
  ): PluginManifestRecord {
    const plugins = this.readState(config)
    const cleanId = input.id.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-')
    if (!cleanId) {
      throw new Error('ID plugin tidak valid.')
    }
    if (plugins.some((p) => p.id === cleanId)) {
      throw new Error(`Plugin dengan ID "${cleanId}" sudah terdaftar.`)
    }

    const created: PluginManifestRecord = {
      id: cleanId,
      name: input.name.trim(),
      version: input.version.trim(),
      description: input.description.trim(),
      permissions: input.permissions.map((p) => p.trim()).filter(Boolean),
      compatible: true,
      enabled: true,
      source: 'custom',
    }

    plugins.push(created)
    this.writeState(config, plugins)
    monitoringService.recordLog(
      'info',
      'plugins',
      `Plugin kustom "${created.name}" (${created.version}) didaftarkan.`,
    )
    return created
  }

  remove(config: RuntimeConfig, pluginId: string): boolean {
    const plugins = this.readState(config)
    const target = plugins.find((p) => p.id === pluginId)
    if (!target) return false
    if (target.source === 'builtin') {
      throw new Error('Plugin bawaan tidak dapat dihapus, hanya bisa dinonaktifkan.')
    }
    this.writeState(
      config,
      plugins.filter((p) => p.id !== pluginId),
    )
    monitoringService.recordLog(
      'info',
      'plugins',
      `Plugin kustom "${target.name}" dihapus.`,
    )
    return true
  }
}

export const pluginService = new PluginService()
