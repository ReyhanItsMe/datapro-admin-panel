import fs from 'node:fs'
import path from 'node:path'
import { MariaDbAdapter } from '@datapro/adapter-mariadb'
import { AdapterRegistry, adapterEntries } from '@datapro/core'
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
  SslOptionsConfig,
} from '@datapro/contracts'
import { decryptSecret, encryptSecret } from '@datapro/security'
import { resolveConfigPath, type RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import { resolveStorageDir } from './settingsService.js'
import { sshTunnelService } from './sshTunnelService.js'

export interface StoredSshTunnelConfig {
  enabled: boolean
  host: string
  port: number
  username: string
  authMethod: 'password' | 'privateKey'
  encryptedPassword?: string
  encryptedPrivateKey?: string
}

export interface StoredSslConfig {
  ca?: string
  cert?: string
  encryptedKey?: string
  rejectUnauthorized?: boolean
}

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
  sslConfig?: StoredSslConfig
  sshTunnel?: StoredSshTunnelConfig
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
  hasCustomSsl: boolean
  sslRejectUnauthorized: boolean
  sshEnabled: boolean
  sshHost?: string
  sshPort?: number
  sshUsername?: string
  sshAuthMethod?: 'password' | 'privateKey'
  hasSshSecret?: boolean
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
  sslCa?: string
  sslCert?: string
  sslKey?: string
  sslRejectUnauthorized?: boolean
  sshEnabled?: boolean
  sshHost?: string
  sshPort?: number
  sshUsername?: string
  sshAuthMethod?: 'password' | 'privateKey'
  sshPassword?: string
  sshPrivateKey?: string
}

export class ConnectionService {
  /**
   * Engine → adapter, dikelola `AdapterRegistry` (@datapro/core).
   * Menambah engine baru cukup satu entri di sini — tidak ada rantai if/else
   * lagi, dan adapter tetap dibuat malas + di-cache satu instance per engine.
   */
  private readonly registry: AdapterRegistry

  constructor() {
    this.registry = new AdapterRegistry(
      adapterEntries([
        {
          engine: 'sqlite',
          create: () => new SqliteAdapter({ baseDir: this.getBaseDir() }),
        },
        {
          engine: 'mysql',
          create: () => new MysqlAdapter({ engine: 'mysql' }),
        },
        // Adapter MariaDB menambal dialek MariaDB (utf8mb4, dateStrings,
        // pemetaan error, deteksi versi/kapabilitas) di atas protokol MySQL.
        { engine: 'mariadb', create: () => new MariaDbAdapter() },
        { engine: 'postgresql', create: () => new PostgresAdapter() },
        { engine: 'mongodb', create: () => new MongoAdapter() },
        { engine: 'redis', create: () => new RedisAdapter() },
      ]),
    )
  }

  private getBaseDir(): string {
    return path.dirname(resolveConfigPath())
  }

  private getConnectionsFilePath(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'connections.json')
  }

  getAdapter(engine: DatabaseEngineId): DatabaseAdapter | null {
    return this.registry.get(engine)
  }

  /** Engine yang punya adapter terdaftar (dipakai endpoint capability & uji). */
  listSupportedEngines(): DatabaseEngineId[] {
    return this.registry.listEngines()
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
      hasCustomSsl: Boolean(
        record.sslConfig?.ca ||
          record.sslConfig?.cert ||
          record.sslConfig?.encryptedKey,
      ),
      sslRejectUnauthorized: record.sslConfig?.rejectUnauthorized ?? true,
      sshEnabled: Boolean(record.sshTunnel?.enabled),
      sshHost: record.sshTunnel?.host,
      sshPort: record.sshTunnel?.port,
      sshUsername: record.sshTunnel?.username,
      sshAuthMethod: record.sshTunnel?.authMethod,
      hasSshSecret: Boolean(
        record.sshTunnel?.encryptedPassword ||
          record.sshTunnel?.encryptedPrivateKey,
      ),
      status: connected ? 'connected' : 'disconnected',
      lastLatencyMs: record.lastLatencyMs,
      lastTestedAt: record.lastTestedAt ?? 'Belum diuji',
    }
  }

  private toConnectionConfig(
    record: StoredConnectionRecord,
    config: RuntimeConfig,
    overrideHostPort?: { host: string; port: number },
  ): ConnectionConfig {
    let sslOptions: SslOptionsConfig | undefined
    if (record.ssl && record.sslConfig) {
      sslOptions = {
        ca: record.sslConfig.ca || undefined,
        cert: record.sslConfig.cert || undefined,
        key: record.sslConfig.encryptedKey
          ? decryptSecret(
              record.sslConfig.encryptedKey,
              config.auth.blowfishSecret,
            )
          : undefined,
        rejectUnauthorized: record.sslConfig.rejectUnauthorized,
      }
    }

    return {
      id: record.id,
      name: record.name,
      engine: record.engine,
      group: record.group,
      host: overrideHostPort?.host ?? record.host,
      port: overrideHostPort?.port ?? record.port,
      database: record.database,
      username: record.username,
      password: record.encryptedPassword
        ? decryptSecret(record.encryptedPassword, config.auth.blowfishSecret)
        : undefined,
      filePath: record.filePath,
      ssl: record.ssl,
      sslOptions,
    }
  }

  private buildSslConfig(
    config: RuntimeConfig,
    input: Partial<UpsertConnectionInput>,
    existing?: StoredSslConfig,
  ): StoredSslConfig | undefined {
    const ca = input.sslCa !== undefined ? input.sslCa.trim() : existing?.ca
    const cert =
      input.sslCert !== undefined ? input.sslCert.trim() : existing?.cert
    const encryptedKey =
      input.sslKey !== undefined && input.sslKey.trim() !== ''
        ? encryptSecret(input.sslKey.trim(), config.auth.blowfishSecret)
        : existing?.encryptedKey
    const rejectUnauthorized =
      input.sslRejectUnauthorized ?? existing?.rejectUnauthorized ?? true

    if (!ca && !cert && !encryptedKey && rejectUnauthorized === true) {
      return undefined
    }
    return {
      ca: ca || undefined,
      cert: cert || undefined,
      encryptedKey,
      rejectUnauthorized,
    }
  }

  private buildSshTunnelConfig(
    config: RuntimeConfig,
    input: Partial<UpsertConnectionInput>,
    existing?: StoredSshTunnelConfig,
  ): StoredSshTunnelConfig | undefined {
    const enabled = input.sshEnabled ?? existing?.enabled ?? false
    if (!enabled) return undefined

    return {
      enabled: true,
      host: input.sshHost?.trim() ?? existing?.host ?? '',
      port: input.sshPort ?? existing?.port ?? 22,
      username: input.sshUsername?.trim() ?? existing?.username ?? 'root',
      authMethod: input.sshAuthMethod ?? existing?.authMethod ?? 'password',
      encryptedPassword:
        input.sshPassword !== undefined && input.sshPassword !== ''
          ? encryptSecret(input.sshPassword, config.auth.blowfishSecret)
          : existing?.encryptedPassword,
      encryptedPrivateKey:
        input.sshPrivateKey !== undefined && input.sshPrivateKey.trim() !== ''
          ? encryptSecret(input.sshPrivateKey, config.auth.blowfishSecret)
          : existing?.encryptedPrivateKey,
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
      sslConfig: isSqlite ? undefined : this.buildSslConfig(config, input),
      sshTunnel: isSqlite ? undefined : this.buildSshTunnelConfig(config, input),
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
      sslConfig: isSqlite
        ? undefined
        : this.buildSslConfig(config, input, existing.sslConfig),
      sshTunnel: isSqlite
        ? undefined
        : this.buildSshTunnelConfig(config, input, existing.sshTunnel),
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
    await sshTunnelService.closeTunnel(id)

    const next = records.filter((rec) => rec.id !== id)
    this.writeRecords(config, next)
    return true
  }

  private async openRecordSshTunnel(
    tunnelKey: string,
    record: StoredConnectionRecord,
    config: RuntimeConfig,
  ): Promise<{ host: string; port: number } | undefined> {
    const ssh = record.sshTunnel
    if (!ssh?.enabled || record.engine === 'sqlite') return undefined
    if (!ssh.host) {
      throw new Error('SSH Host wajib diisi saat SSH Tunnel diaktifkan.')
    }

    const endpoint = await sshTunnelService.openTunnel(tunnelKey, {
      sshHost: ssh.host,
      sshPort: ssh.port || 22,
      sshUsername: ssh.username || 'root',
      sshPassword: ssh.encryptedPassword
        ? decryptSecret(ssh.encryptedPassword, config.auth.blowfishSecret)
        : undefined,
      sshPrivateKey: ssh.encryptedPrivateKey
        ? decryptSecret(ssh.encryptedPrivateKey, config.auth.blowfishSecret)
        : undefined,
      targetHost: record.host,
      targetPort: record.port,
    })
    return { host: endpoint.localHost, port: endpoint.localPort }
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

    const testTunnelKey = `${record.id}:test`
    let overrideHostPort: { host: string; port: number } | undefined
    try {
      overrideHostPort = await this.openRecordSshTunnel(
        testTunnelKey,
        record,
        config,
      )
      const result = await adapter.testConnection(
        this.toConnectionConfig(record, config, overrideHostPort),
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
    } finally {
      await sshTunnelService.closeTunnel(testTunnelKey)
    }
  }

  async connect(
    config: RuntimeConfig,
    id: string,
  ): Promise<ConnectionProfilePublic> {
    const record = this.getRecord(config, id)
    if (!record) {
      throw AppError.notFound('Profil koneksi tidak ditemukan.')
    }

    const adapter = this.getAdapter(record.engine)
    if (!adapter) {
      throw AppError.badRequest(
        `Adapter engine "${record.engine}" belum diaktifkan pada tahap ini.`,
      )
    }

    const overrideHostPort = await this.openRecordSshTunnel(
      record.id,
      record,
      config,
    )
    try {
      await adapter.connect(
        this.toConnectionConfig(record, config, overrideHostPort),
      )
    } catch (err) {
      await sshTunnelService.closeTunnel(record.id)
      throw err
    }
    return this.toPublicProfile(record)
  }

  async disconnect(
    config: RuntimeConfig,
    id: string,
  ): Promise<ConnectionProfilePublic> {
    const record = this.getRecord(config, id)
    if (!record) {
      throw AppError.notFound('Profil koneksi tidak ditemukan.')
    }

    const adapter = this.getAdapter(record.engine)
    if (adapter?.isConnected(id)) {
      await adapter.disconnect(id)
    }
    await sshTunnelService.closeTunnel(id)

    return this.toPublicProfile(record)
  }

  /**
   * Putuskan semua koneksi aktif lalu tutup tunnel-nya.
   * Dipakai `lifecycle.onStop` saat server menerima SIGINT/SIGTERM.
   */
  async disconnectAll(config: RuntimeConfig): Promise<number> {
    const connected = this.list(config).filter((profile) => profile.status === 'connected')
    let closed = 0
    for (const profile of connected) {
      try {
        await this.disconnect(config, profile.id)
        closed += 1
      } catch {
        // Satu koneksi yang gagal ditutup tidak boleh menghalangi sisanya.
      }
    }
    return closed
  }

  getConnectedAdapter(
    config: RuntimeConfig,
    id: string,
  ): { adapter: DatabaseAdapter; record: StoredConnectionRecord } {
    const record = this.getRecord(config, id)
    if (!record) {
      throw AppError.notFound('Profil koneksi tidak ditemukan.')
    }
    const adapter = this.getAdapter(record.engine)
    if (!adapter) {
      throw AppError.badRequest(
        `Adapter engine "${record.engine}" belum diaktifkan pada tahap ini.`,
      )
    }
    if (!adapter.isConnected(id)) {
      throw AppError.conflict(
        `Koneksi "${record.name}" belum dihubungkan. Klik Hubungkan terlebih dahulu.`,
      )
    }
    return { adapter, record }
  }
}

export const connectionService = new ConnectionService()
