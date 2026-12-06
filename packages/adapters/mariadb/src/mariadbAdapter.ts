import type {
  ConnectionConfig,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseEngineId,
  DatabaseTableEntry,
  QueryExecuteOptions,
  QueryResult,
  TableMetadata,
} from '@datapro/contracts'
import { MysqlAdapter, type MysqlDriver } from '@datapro/adapter-mysql'
import { buildMariadbConnectionOptions } from './mariadbConnection.js'
import { mapMariadbError } from './mariadbErrors.js'
import {
  describeMariadbCapabilities,
  parseMariadbVersion,
  type MariadbCapabilities,
  type MariadbVersion,
} from './mariadbVersion.js'

export interface MariaDbAdapterOptions {
  /** Driver mysql2 yang bisa di-inject (dipakai unit test). */
  driver?: MysqlDriver
}

const FALLBACK_MESSAGE = 'Gagal berkomunikasi dengan server MariaDB.'

/**
 * Adapter MariaDB.
 *
 * MariaDB memakai protokol wire yang sama dengan MySQL, jadi lapisan
 * pool/query/metadata dipakai ulang dari `MysqlAdapter` (engine dipaksa
 * `mariadb`). Yang ditambahkan di sini adalah bagian yang memang berbeda:
 *
 * 1. opsi koneksi dialek MariaDB (`buildMariadbConnectionOptions`),
 * 2. pemetaan error MariaDB → pesan Bahasa Indonesia,
 * 3. deteksi versi & kapabilitas fitur per koneksi (JSON asli, RETURNING,
 *    SYSTEM VERSIONING, `sys` schema, atomic DDL) supaya UI tidak menawarkan
 *    fitur yang tidak didukung server target.
 */
export class MariaDbAdapter implements DatabaseAdapter {
  readonly engine: DatabaseEngineId = 'mariadb'

  private readonly inner: MysqlAdapter
  private readonly versions = new Map<string, MariadbVersion>()
  private readonly capabilities = new Map<string, MariadbCapabilities>()

  constructor(options: MariaDbAdapterOptions = {}) {
    this.inner = new MysqlAdapter({
      engine: 'mariadb',
      driver: options.driver,
      buildConnectionOptions: buildMariadbConnectionOptions,
    })
  }

  /** Versi server yang terdeteksi saat `connect()`, atau `null` bila belum terhubung. */
  getServerVersion(connectionId: string): MariadbVersion | null {
    return this.versions.get(connectionId) ?? null
  }

  /** Matriks kapabilitas fitur MariaDB untuk koneksi ini, atau `null` bila versi tak terbaca. */
  getCapabilities(connectionId: string): MariadbCapabilities | null {
    return this.capabilities.get(connectionId) ?? null
  }

  async testConnection(
    config: ConnectionConfig,
  ): Promise<ConnectionTestResult> {
    const result = await this.inner.testConnection(config)
    if (!result.ok) {
      // Pesan dari driver masih mentah (`ECONNREFUSED: …`); terjemahkan dulu
      // supaya pengguna tahu apa yang harus diperiksa.
      return { ...result, message: mapMariadbError(result.message, result.message) }
    }
    if (!result.serverVersion) return result

    const version = parseMariadbVersion(result.serverVersion)
    const caps = describeMariadbCapabilities(version)
    const features = [
      caps.supportsReturning ? 'RETURNING' : null,
      caps.supportsSystemVersioning ? 'SYSTEM VERSIONING' : null,
      caps.supportsJsonType ? 'JSON' : null,
    ].filter((feature): feature is string => feature !== null)

    return {
      ...result,
      serverVersion: version.label,
      message: features.length
        ? `${result.message} Fitur terdeteksi: ${features.join(', ')}.`
        : result.message,
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    try {
      await this.inner.connect(config)
    } catch (error) {
      throw new Error(
        mapMariadbError(error, `Gagal terhubung ke server MariaDB.`),
        { cause: error },
      )
    }

    const version = await this.readVersion(config.id)
    if (!version) {
      this.versions.delete(config.id)
      this.capabilities.delete(config.id)
      return
    }
    this.versions.set(config.id, version)
    this.capabilities.set(config.id, describeMariadbCapabilities(version))
  }

  async disconnect(connectionId: string): Promise<void> {
    this.versions.delete(connectionId)
    this.capabilities.delete(connectionId)
    await this.inner.disconnect(connectionId)
  }

  isConnected(connectionId: string): boolean {
    return this.inner.isConnected(connectionId)
  }

  async listDatabases(connectionId: string): Promise<string[]> {
    return this.guard(() => this.inner.listDatabases(connectionId))
  }

  async listTables(
    connectionId: string,
    database?: string,
  ): Promise<DatabaseTableEntry[]> {
    return this.guard(() => this.inner.listTables(connectionId, database))
  }

  async getTableMetadata(
    connectionId: string,
    table: string,
    database?: string,
  ): Promise<TableMetadata> {
    return this.guard(() =>
      this.inner.getTableMetadata(connectionId, table, database),
    )
  }

  async executeQuery(
    connectionId: string,
    query: string,
    options?: QueryExecuteOptions,
  ): Promise<QueryResult> {
    return this.guard(() =>
      this.inner.executeQuery(connectionId, query, options),
    )
  }

  private async readVersion(
    connectionId: string,
  ): Promise<MariadbVersion | null> {
    try {
      const result = await this.inner.executeQuery(
        connectionId,
        'SELECT VERSION() AS version',
      )
      const firstRow = result.rows[0]
      const raw = firstRow ? Object.values(firstRow)[0] : undefined
      if (raw === undefined || raw === null) return null
      return parseMariadbVersion(String(raw))
    } catch {
      // Versi hanya informasi tambahan — kegagalan deteksi tidak boleh
      // menggagalkan koneksi yang sudah berhasil.
      return null
    }
  }

  private async guard<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation()
    } catch (error) {
      throw new Error(mapMariadbError(error, FALLBACK_MESSAGE), {
        cause: error,
      })
    }
  }
}
