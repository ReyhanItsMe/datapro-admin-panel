import fs from 'node:fs'
import path from 'node:path'
import { resolveConfigPath, type RuntimeConfig } from '../config/authConfig.js'
import { monitoringService } from './monitoringService.js'
import {
  scanPluginDirectory,
  type PluginEntryConfig,
  type PluginSecurityReport,
} from './pluginSecurityScanner.js'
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
  entry?: PluginEntryConfig
  trusted?: boolean
  trustedHash?: string
  integrityMismatch?: boolean
  security?: PluginSecurityReport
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
    trusted: true,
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
    trusted: true,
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
    trusted: true,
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
    trusted: true,
  },
]

export class PluginService {
  private getPluginsFile(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'plugins.json')
  }

  resolvePluginRootAbs(plugin: PluginManifestRecord): string | null {
    if (!plugin.pluginDir) return null
    const rootDir = path.dirname(resolveConfigPath())
    const resolved = path.resolve(rootDir, plugin.pluginDir)
    const pluginsRoot = path.resolve(rootDir, 'plugins')
    if (!resolved.startsWith(`${pluginsRoot}${path.sep}`)) {
      return null
    }
    return resolved
  }

  private parseManifestFile(
    manifestPath: string,
    folder: 'official' | 'community',
    pluginDir: string,
    pluginDirAbs: string,
  ): PluginManifestRecord | null {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(manifestPath, 'utf8'),
      ) as Partial<PluginManifestRecord>
      if (!parsed.id || !parsed.name || !parsed.version) return null

      const rawEntry = parsed.entry
      const entry: PluginEntryConfig | undefined =
        rawEntry && typeof rawEntry === 'object'
          ? {
              ...(typeof rawEntry.server === 'string' && rawEntry.server.trim()
                ? { server: rawEntry.server.trim() }
                : {}),
              ...(typeof rawEntry.client === 'string' && rawEntry.client.trim()
                ? { client: rawEntry.client.trim() }
                : {}),
            }
          : undefined

      const hasCodeEntry = Boolean(entry?.server || entry?.client)
      const security = hasCodeEntry
        ? scanPluginDirectory(pluginDirAbs, entry)
        : undefined

      const isOfficialSafe =
        folder === 'official' && (!security || security.safe)
      const defaultEnabled =
        hasCodeEntry && folder === 'community'
          ? false
          : security && !security.safe
            ? false
            : parsed.enabled !== false

      return {
        id: String(parsed.id),
        name: String(parsed.name),
        version: String(parsed.version),
        description: String(parsed.description ?? ''),
        permissions: Array.isArray(parsed.permissions)
          ? parsed.permissions.map(String)
          : [],
        compatible: parsed.compatible !== false,
        enabled: defaultEnabled,
        source: folder,
        pluginDir,
        ...(typeof parsed.widget === 'string' ? { widget: parsed.widget } : {}),
        ...(typeof parsed.tracksDir === 'string'
          ? { tracksDir: parsed.tracksDir }
          : {}),
        ...(hasCodeEntry ? { entry } : {}),
        ...(security ? { security } : {}),
        trusted: isOfficialSafe || !hasCodeEntry,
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
            subDir,
          )
          if (record && !seenIds.has(record.id)) {
            seenIds.add(record.id)
            results.push(record)
          }
        }

        // 2. Fallback for legacy standalone *.json manifests (manifest-only, no code execution)
        for (const entry of entries) {
          if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.json')) {
            continue
          }
          const record = this.parseManifestFile(
            path.join(dir, entry.name),
            folder,
            `plugins/${folder}`,
            dir,
          )
          if (record && !record.entry && !seenIds.has(record.id)) {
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
        if (!saved) return { ...base }

        const hasCode = Boolean(base.entry?.server || base.entry?.client)
        if (!hasCode) {
          return {
            ...base,
            enabled: Boolean(saved.enabled),
            trusted: true,
          }
        }

        if (base.security && !base.security.safe) {
          return {
            ...base,
            enabled: false,
            trusted: false,
          }
        }

        if (base.source === 'official') {
          return {
            ...base,
            enabled: Boolean(saved.enabled),
            trusted: true,
          }
        }

        // Community code plugin: must match saved trustedHash
        const currentHash = base.security?.codeHash
        const savedHash = saved.trustedHash
        const hashMatches = Boolean(
          saved.trusted && currentHash && savedHash && currentHash === savedHash,
        )
        const tampered = Boolean(saved.trusted && savedHash && currentHash !== savedHash)

        return {
          ...base,
          trusted: hashMatches,
          ...(savedHash ? { trustedHash: savedHash } : {}),
          ...(tampered ? { integrityMismatch: true } : {}),
          enabled: hashMatches ? Boolean(saved.enabled) : false,
        }
      })

      for (const item of stored) {
        if (!merged.some((m) => m.id === item.id)) {
          merged.push({ ...item, source: 'custom', trusted: true })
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
    const compact = plugins.map((p) => ({
      id: p.id,
      name: p.name,
      version: p.version,
      description: p.description,
      permissions: p.permissions,
      compatible: p.compatible,
      enabled: p.enabled,
      source: p.source,
      ...(p.trusted ? { trusted: true } : {}),
      ...(p.trustedHash ? { trustedHash: p.trustedHash } : {}),
    }))
    fs.writeFileSync(filePath, `${JSON.stringify(compact, null, 2)}\n`, 'utf8')
  }

  list(config: RuntimeConfig): PluginManifestRecord[] {
    return this.readState(config)
  }

  getById(config: RuntimeConfig, pluginId: string): PluginManifestRecord | null {
    return this.readState(config).find((p) => p.id === pluginId) ?? null
  }

  trust(config: RuntimeConfig, pluginId: string): PluginManifestRecord | null {
    const plugins = this.readState(config)
    const idx = plugins.findIndex((p) => p.id === pluginId)
    if (idx === -1) return null

    const target = plugins[idx]
    if (target.security && !target.security.safe) {
      throw new Error(
        `Plugin "${target.name}" diblokir oleh Security Scanner: ${target.security.criticalIssues[0] ?? 'terdapat pola kode berisiko.'}`,
      )
    }

    const updated: PluginManifestRecord = {
      ...target,
      trusted: true,
      trustedHash: target.security?.codeHash,
      integrityMismatch: false,
      enabled: true,
    }
    plugins[idx] = updated
    this.writeState(config, plugins)
    monitoringService.recordLog(
      'info',
      'plugins',
      `Plugin "${updated.name}" diaudit & di-trust (hash ${updated.trustedHash?.slice(0, 12) ?? 'static'}).`,
    )
    return updated
  }

  toggle(
    config: RuntimeConfig,
    pluginId: string,
    enabled: boolean,
  ): PluginManifestRecord | null {
    const plugins = this.readState(config)
    const idx = plugins.findIndex((p) => p.id === pluginId)
    if (idx === -1) return null

    const target = plugins[idx]
    if (enabled && target.security && !target.security.safe) {
      throw new Error(
        `Plugin "${target.name}" diblokir oleh Security Scanner: ${target.security.criticalIssues[0] ?? 'terdapat kode berbahaya.'}`,
      )
    }

    if (
      enabled &&
      (target.entry?.server || target.entry?.client) &&
      !target.trusted
    ) {
      throw new Error(
        `Plugin "${target.name}" mengandung kode eksekusi dan wajib melalui persetujuan Trust terlebih dahulu.`,
      )
    }

    const updated = { ...target, enabled }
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
      trusted: true,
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
