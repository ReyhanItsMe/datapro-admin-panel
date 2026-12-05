import fs from 'node:fs'
import path from 'node:path'
import { MongoAdapter } from '@datapro/adapter-mongodb'
import { MysqlAdapter } from '@datapro/adapter-mysql'
import { PostgresAdapter } from '@datapro/adapter-postgresql'
import { RedisAdapter } from '@datapro/adapter-redis'
import { SqliteAdapter } from '@datapro/adapter-sqlite'
import type {
  ConnectionConfig,
  ConnectionGroupId,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseEngineId,
} from '@datapro/contracts'
import { decryptSecret, encryptSecret } from '@datapro/security'
import { resolveConfigPath, type RuntimeConfig } from '../config/authConfig.js'
import { resolveStorageDir } from './settingsService.js'

export interface StoredConnectionRecord {
  id: string
  name: string
  engine: DatabaseEngineId
  group: ConnectionGroupId
  host: string
  port: number
  database: string
  username: string
  encryptedPassword?: string
  filePath?: string
  ssl: boolean
  lastLatencyMs?: number
  lastTestedAt?: string
}

export interface ConnectionProfilePublic {
  id: string
  name: string
  engine: DatabaseEngineId
  group: ConnectionGroupId
  host: string
  port: number
  database: string
  username: string
  filePath?: string
  ssl: boolean
  hasPassword: boolean
  status: 'connected' | 'disconnected' | 'error'
  lastLatencyMs?: number
  lastTestedAt?: string
}

export interface UpsertConnectionInput {
  name: string
  engine: DatabaseEngineId
  group: ConnectionGroupId
  host?: string
  port?: number
  database: string
  username?: string
  password?: string
  filePath?: string
  ssl?: boolean
}

export class ConnectionService {
  private readonly adapters = new Map<string, DatabaseAdapter>()

  private getBaseDir(): string {
    return path.dirname(resolveConfigPath())
  }

  private getConnectionsFilePath(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'connections.json')
  }

  getAdapter(engine: DatabaseEngineId): DatabaseAdapter | null {
    if (engine === 'sqlite') {
      let adapter = this.adapters.get('sqlite')
      if (!adapter) {
        adapter = new SqliteAdapter({ baseDir: this.getBaseDir() })
        this.adapters.set('sqlite', adapter)
      }
      return adapter
    }
    if (engine === 'mysql' || engine === 'mariadb') {
      let adapter = this.adapters.get(engine)
      if (!adapter) {
        adapter = new MysqlAdapter({ engine })
        this.adapters.set(engine, adapter)
      }
      return adapter
    }
    if (engine === 'postgresql') {
      let adapter = this.adapters.get('postgresql')
      if (!adapter) {
        adapter = new PostgresAdapter()
        this.adapters.set('postgresql', adapter)
      }
      return adapter
    }
    if (engine === 'mongodb') {
      let adapter = this.adapters.get('mongodb')
      if (!adapter) {
        adapter = new MongoAdapter()
        this.adapters.set('mongodb', adapter)
      }
      return adapter
    }
    if (engine === 'redis') {
      let adapter = this.adapters.get('redis')
      if (!adapter) {
        adapter = new RedisAdapter()
        this.adapters.set('redis', adapter)
      }
      return adapter
    }
    return null
  }

  private readRecords(config: RuntimeConfig): StoredConnectionRecord[] {
    const filePath = this.getConnectionsFilePath(config)
    if (!fs.existsSync(filePath)) {
      return []
    }
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
      return Array.isArray(raw) ? (raw as StoredConnectionRecord[]) : []
    } catch {
      return []
    }
  }

  private writeRecords(
    config: RuntimeConfig,
    records: StoredConnectionRecord[],
  ): void {
    const filePath = this.getConnectionsFilePath(config)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, `${JSON.stringify(records, null, 2)}\n`, 'utf8')
  }

  private toPublicProfile(
    record: StoredConnectionRecord,
  ): ConnectionProfilePublic {
    const adapter = this.getAdapter(record.engine)
    const connected = adapter ? adapter.isConnected(record.id) : false
    return {
      id: record.id,
      name: record.name,
      engine: record.engine,
      group: record.group,
      host: record.host,
      port: record.port,
      database: record.database,
      username: record.username,
      filePath: record.filePath,
      ssl: record.ssl,
      hasPassword: Boolean(record.encryptedPassword),
      status: connected ? 'connected' : 'disconnected',
      lastLatencyMs: record.lastLatencyMs,
      lastTestedAt: record.lastTestedAt ?? 'Belum diuji',
    }
  }

  private toConnectionConfig(
    record: StoredConnectionRecord,
    config: RuntimeConfig,
  ): ConnectionConfig {
    return {
      id: record.id,
      name: record.name,
      engine: record.engine,
      group: record.group,
      host: record.host,
      port: record.port,
      database: record.database,
      username: record.username,
      password: record.encryptedPassword
        ? decryptSecret(record.encryptedPassword, config.auth.blowfishSecret)
        : undefined,
      filePath: record.filePath,
      ssl: record.ssl,
    }
  }

  list(config: RuntimeConfig): ConnectionProfilePublic[] {
    return this.readRecords(config).map((rec) => this.toPublicProfile(rec))
  }

  getRecord(
    config: RuntimeConfig,
    id: string,
  ): StoredConnectionRecord | undefined {
    return this.readRecords(config).find((rec) => rec.id === id)
  }

  create(
    config: RuntimeConfig,
    input: UpsertConnectionInput,
  ): ConnectionProfilePublic {
    const records = this.readRecords(config)
    const isSqlite = input.engine === 'sqlite'
    const defaultPortMap: Record<DatabaseEngineId, number> = {
      postgresql: 5432,
      mysql: 3306,
      mariadb: 3306,
      mongodb: 27017,
      redis: 6379,
      sqlite: 0,
    }
    const defaultPort = defaultPortMap[input.engine]
    const defaultUsername =
      input.engine === 'postgresql'
        ? 'postgres'
        : input.engine === 'mongodb' || input.engine === 'redis'
          ? ''
          : 'root'
    const newRecord: StoredConnectionRecord = {
      id: `conn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      engine: input.engine,
      group: input.group,
      host: isSqlite ? 'localhost' : (input.host?.trim() || '127.0.0.1'),
      port: isSqlite ? 0 : (input.port ?? defaultPort),
      database:
        input.database.trim() ||
        (isSqlite ? 'main' : input.engine === 'redis' ? '0' : ''),
      username: isSqlite
        ? 'local'
        : (input.username?.trim() ?? defaultUsername),
      encryptedPassword:
        !isSqlite && input.password
          ? encryptSecret(input.password, config.auth.blowfishSecret)
          : undefined,
      filePath: isSqlite ? input.filePath?.trim() : undefined,
      ssl: isSqlite ? false : Boolean(input.ssl),
      lastTestedAt: 'Belum diuji',
    }

    records.unshift(newRecord)
    this.writeRecords(config, records)
    return this.toPublicProfile(newRecord)
  }

  update(
    config: RuntimeConfig,
    id: string,
    input: Partial<UpsertConnectionInput>,
  ): ConnectionProfilePublic | null {
    const records = this.readRecords(config)
    const idx = records.findIndex((rec) => rec.id === id)
    if (idx === -1) return null

    const existing = records[idx]
    const nextEngine = input.engine ?? existing.engine
    const isSqlite = nextEngine === 'sqlite'

    const updated: StoredConnectionRecord = {
      ...existing,
      name: input.name?.trim() ?? existing.name,
      engine: nextEngine,
      group: input.group ?? existing.group,
      host: isSqlite
        ? 'localhost'
        : (input.host?.trim() ?? existing.host),
      port: isSqlite ? 0 : (input.port ?? existing.port),
      database: input.database?.trim() ?? existing.database,
      username: isSqlite
        ? 'local'
        : (input.username?.trim() ?? existing.username),
      encryptedPassword: isSqlite
        ? undefined
        : input.password !== undefined && input.password !== ''
          ? encryptSecret(input.password, config.auth.blowfishSecret)
          : existing.encryptedPassword,
      filePath: isSqlite
        ? (input.filePath?.trim() ?? existing.filePath)
        : undefined,
      ssl: isSqlite ? false : (input.ssl ?? existing.ssl),
    }

    records[idx] = updated
    this.writeRecords(config, records)
    return this.toPublicProfile(updated)
  }

  async remove(config: RuntimeConfig, id: string): Promise<boolean> {
    const records = this.readRecords(config)
    const target = records.find((rec) => rec.id === id)
    if (!target) return false

    const adapter = this.getAdapter(target.engine)
    if (adapter?.isConnected(id)) {
      await adapter.disconnect(id)
    }

    const next = records.filter((rec) => rec.id !== id)
    this.writeRecords(config, next)
    return true
  }

  async testConnection(
    config: RuntimeConfig,
    id: string,
  ): Promise<ConnectionTestResult> {
    const records = this.readRecords(config)
    const idx = records.findIndex((rec) => rec.id === id)
    if (idx === -1) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }

    const record = records[idx]
    const adapter = this.getAdapter(record.engine)
    if (!adapter) {
      return {
        ok: false,
        latencyMs: 0,
        message: `Adapter engine "${record.engine}" belum diaktifkan pada tahap ini. Saat ini SQLite sudah aktif penuh.`,
      }
    }

    const result = await adapter.testConnection(
      this.toConnectionConfig(record, config),
    )

    if (result.ok) {
      records[idx] = {
        ...record,
        lastLatencyMs: result.latencyMs,
        lastTestedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      }
      this.writeRecords(config, records)
    }

    return result
  }

  async connect(
    config: RuntimeConfig,
    id: string,
  ): Promise<ConnectionProfilePublic> {
    const record = this.getRecord(config, id)
    if (!record) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }

    const adapter = this.getAdapter(record.engine)
    if (!adapter) {
      throw new Error(
        `Adapter engine "${record.engine}" belum diaktifkan pada tahap ini.`,
      )
    }

    await adapter.connect(this.toConnectionConfig(record, config))
    return this.toPublicProfile(record)
  }

  async disconnect(
    config: RuntimeConfig,
    id: string,
  ): Promise<ConnectionProfilePublic> {
    const record = this.getRecord(config, id)
    if (!record) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }

    const adapter = this.getAdapter(record.engine)
    if (adapter?.isConnected(id)) {
      await adapter.disconnect(id)
    }

    return this.toPublicProfile(record)
  }

  getConnectedAdapter(
    config: RuntimeConfig,
    id: string,
  ): { adapter: DatabaseAdapter; record: StoredConnectionRecord } {
    const record = this.getRecord(config, id)
    if (!record) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }
    const adapter = this.getAdapter(record.engine)
    if (!adapter) {
      throw new Error(
        `Adapter engine "${record.engine}" belum diaktifkan pada tahap ini.`,
      )
    }
    if (!adapter.isConnected(id)) {
      throw new Error(
        `Koneksi "${record.name}" belum dihubungkan. Klik Hubungkan terlebih dahulu.`,
      )
    }
    return { adapter, record }
  }
}

export const connectionService = new ConnectionService()
