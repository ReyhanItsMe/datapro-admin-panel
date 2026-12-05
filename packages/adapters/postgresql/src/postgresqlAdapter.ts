import type {
  ConnectionConfig,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseColumnMeta,
  DatabaseEngineId,
  DatabaseForeignKeyMeta,
  DatabaseIndexMeta,
  DatabaseTableEntry,
  QueryCellValue,
  QueryExecuteOptions,
  QueryResult,
  TableMetadata,
} from '@datapro/contracts'
import pg, { type PoolConfig, type QueryResult as PgQueryResult } from 'pg'

export interface PostgresPoolLike {
  query(
    text: string,
    values?: unknown[],
  ): Promise<Pick<PgQueryResult, 'rows' | 'fields' | 'rowCount' | 'command'>>
  end(): Promise<void>
}

export interface PostgresDriver {
  createPool(config: PoolConfig): PostgresPoolLike
}

export interface PostgresAdapterOptions {
  driver?: PostgresDriver
}

interface ActivePostgresSession {
  config: ConnectionConfig
  pools: Map<string, PostgresPoolLike>
}

function normalizeCellValue(val: unknown): QueryCellValue {
  if (val === null || val === undefined) return null
  if (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  ) {
    return val
  }
  if (typeof val === 'bigint') {
    const asNumber = Number(val)
    return Number.isSafeInteger(asNumber) ? asNumber : val.toString()
  }
  if (val instanceof Date) {
    return val.toISOString()
  }
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
    return `<BYTEA ${val.byteLength} bytes>`
  }
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  }
  return String(val)
}

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function normalizeIndexType(raw: string | undefined): DatabaseIndexMeta['type'] {
  const upper = (raw ?? '').toUpperCase()
  if (upper === 'HASH') return 'HASH'
  return 'BTREE'
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const code = (error as { code?: string }).code
    return code ? `${code}: ${error.message}` : error.message
  }
  return fallback
}

function parseQualifiedTable(table: string): { schema: string; name: string } {
  const idx = table.indexOf('.')
  if (idx > 0) {
    return {
      schema: table.slice(0, idx),
      name: table.slice(idx + 1),
    }
  }
  return { schema: 'public', name: table }
}

export function buildPostgresPoolConfig(
  config: ConnectionConfig,
  databaseOverride?: string,
): PoolConfig {
  const poolConfig: PoolConfig = {
    host: config.host || '127.0.0.1',
    port: config.port > 0 ? config.port : 5432,
    user: config.username || 'postgres',
    password: config.password ?? '',
    database: databaseOverride || config.database || 'postgres',
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  }

  if (config.ssl) {
    poolConfig.ssl = {
      rejectUnauthorized: config.sslOptions?.rejectUnauthorized ?? false,
      ...(config.sslOptions?.ca ? { ca: config.sslOptions.ca } : {}),
      ...(config.sslOptions?.cert ? { cert: config.sslOptions.cert } : {}),
      ...(config.sslOptions?.key ? { key: config.sslOptions.key } : {}),
    }
  }

  return poolConfig
}

export class PostgresAdapter implements DatabaseAdapter {
  readonly engine: DatabaseEngineId = 'postgresql'
  private readonly driver: PostgresDriver
  private readonly sessions = new Map<string, ActivePostgresSession>()

  constructor(options: PostgresAdapterOptions = {}) {
    this.driver = options.driver ?? {
      createPool: (poolConfig) => new pg.Pool(poolConfig),
    }
  }

  private getSession(connectionId: string): ActivePostgresSession {
    const session = this.sessions.get(connectionId)
    if (!session) {
      throw new Error(`Koneksi "${connectionId}" belum terhubung.`)
    }
    return session
  }

  private getPoolForDatabase(
    connectionId: string,
    database?: string,
  ): { pool: PostgresPoolLike; databaseName: string } {
    const session = this.getSession(connectionId)
    const databaseName =
      database?.trim() || session.config.database || 'postgres'
    let pool = session.pools.get(databaseName)
    if (!pool) {
      pool = this.driver.createPool(
        buildPostgresPoolConfig(session.config, databaseName),
      )
      session.pools.set(databaseName, pool)
    }
    return { pool, databaseName }
  }

  async testConnection(config: ConnectionConfig): Promise<ConnectionTestResult> {
    const startedAt = performance.now()
    const pool = this.driver.createPool(buildPostgresPoolConfig(config))
    try {
      const res = await pool.query('SELECT version() AS version')
      const versionRow = res.rows[0] as { version?: string } | undefined
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt))
      const shortVersion = versionRow?.version
        ? versionRow.version.split(' ').slice(0, 2).join(' ')
        : undefined
      return {
        ok: true,
        latencyMs,
        serverVersion: shortVersion,
        message: shortVersion
          ? `Terhubung ke ${shortVersion} (${latencyMs} ms)`
          : `Koneksi PostgreSQL berhasil (${latencyMs} ms)`,
      }
    } catch (error) {
      return {
        ok: false,
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
        message: extractErrorMessage(error, 'Gagal terhubung ke PostgreSQL.'),
      }
    } finally {
      await pool.end().catch(() => undefined)
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    await this.disconnect(config.id)
    const dbName = config.database || 'postgres'
    const pool = this.driver.createPool(buildPostgresPoolConfig(config, dbName))
    try {
      await pool.query('SELECT 1')
      const pools = new Map<string, PostgresPoolLike>([[dbName, pool]])
      this.sessions.set(config.id, { config, pools })
    } catch (error) {
      await pool.end().catch(() => undefined)
      throw new Error(
        extractErrorMessage(error, 'Gagal terhubung ke server PostgreSQL.'),
        { cause: error },
      )
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const session = this.sessions.get(connectionId)
    if (!session) return
    await Promise.all(
      Array.from(session.pools.values()).map((pool) =>
        pool.end().catch(() => undefined),
      ),
    )
    this.sessions.delete(connectionId)
  }

  isConnected(connectionId: string): boolean {
    return this.sessions.has(connectionId)
  }

  async listDatabases(connectionId: string): Promise<string[]> {
    const session = this.getSession(connectionId)
    const { pool } = this.getPoolForDatabase(connectionId)
    const res = await pool.query(
      `SELECT datname
       FROM pg_database
       WHERE datistemplate = false
       ORDER BY datname`,
    )
    const names = res.rows
      .map((row) => String((row as { datname?: unknown }).datname ?? ''))
      .filter((name) => name.length > 0)

    if (session.config.database && !names.includes(session.config.database)) {
      names.unshift(session.config.database)
    }
    return names.length > 0 ? names : [session.config.database || 'postgres']
  }

  async listTables(
    connectionId: string,
    database?: string,
  ): Promise<DatabaseTableEntry[]> {
    const { pool } = this.getPoolForDatabase(connectionId, database)
    const res = await pool.query(
      `SELECT table_schema, table_name, table_type
       FROM information_schema.tables
       WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
       ORDER BY table_schema, table_name`,
    )

    return res.rows.map((raw) => {
      const row = raw as {
        table_schema?: string
        table_name?: string
        table_type?: string
      }
      const schema = row.table_schema ?? 'public'
      const name = row.table_name ?? ''
      const displayName = schema === 'public' ? name : `${schema}.${name}`
      return {
        name: displayName,
        type:
          String(row.table_type ?? '').toUpperCase().includes('VIEW')
            ? 'view'
            : 'table',
      }
    })
  }

  async getTableMetadata(
    connectionId: string,
    table: string,
    database?: string,
  ): Promise<TableMetadata> {
    const { pool, databaseName } = this.getPoolForDatabase(connectionId, database)
    const { schema, name: tableName } = parseQualifiedTable(table)

    const colRes = await pool.query(
      `SELECT column_name, data_type, udt_name, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2
       ORDER BY ordinal_position`,
      [schema, tableName],
    )

    const constraintRes = await pool.query(
      `SELECT tc.constraint_name,
              tc.constraint_type,
              kcu.column_name,
              ccu.table_name AS foreign_table_name,
              ccu.column_name AS foreign_column_name,
              rc.delete_rule
       FROM information_schema.table_constraints AS tc
       JOIN information_schema.key_column_usage AS kcu
         ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
       LEFT JOIN information_schema.constraint_column_usage AS ccu
         ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
       LEFT JOIN information_schema.referential_constraints AS rc
         ON rc.constraint_name = tc.constraint_name
        AND rc.constraint_schema = tc.table_schema
       WHERE tc.table_schema = $1 AND tc.table_name = $2`,
      [schema, tableName],
    )

    const pkCols = new Set<string>()
    const uniCols = new Set<string>()
    const fkCols = new Set<string>()
    const foreignKeys: DatabaseForeignKeyMeta[] = []
    const fkSeen = new Set<string>()

    for (const raw of constraintRes.rows) {
      const row = raw as {
        constraint_name?: string
        constraint_type?: string
        column_name?: string
        foreign_table_name?: string
        foreign_column_name?: string
        delete_rule?: string
      }
      const cType = String(row.constraint_type ?? '').toUpperCase()
      const col = String(row.column_name ?? '')
      if (cType === 'PRIMARY KEY') pkCols.add(col)
      else if (cType === 'UNIQUE') uniCols.add(col)
      else if (cType === 'FOREIGN KEY') {
        fkCols.add(col)
        const key = `${row.constraint_name}:${col}`
        if (!fkSeen.has(key)) {
          fkSeen.add(key)
          foreignKeys.push({
            name: String(row.constraint_name ?? 'fk'),
            column: col,
            referencesTable: String(row.foreign_table_name ?? ''),
            referencesColumn: String(row.foreign_column_name ?? ''),
            onDelete: String(row.delete_rule ?? 'NO ACTION'),
          })
        }
      }
    }

    const columns: DatabaseColumnMeta[] = colRes.rows.map((raw) => {
      const row = raw as {
        column_name?: string
        data_type?: string
        udt_name?: string
        is_nullable?: string
        column_default?: string | null
      }
      const colName = String(row.column_name ?? '')
      const key: DatabaseColumnMeta['key'] = pkCols.has(colName)
        ? 'PK'
        : fkCols.has(colName)
          ? 'FK'
          : uniCols.has(colName)
            ? 'UNI'
            : undefined

      return {
        name: colName,
        dataType: String(row.data_type || row.udt_name || 'text').toUpperCase(),
        nullable: String(row.is_nullable ?? 'YES').toUpperCase() === 'YES',
        defaultValue:
          row.column_default === null || row.column_default === undefined
            ? 'NULL'
            : String(row.column_default),
        key,
        comment: '',
      }
    })

    const idxRes = await pool.query(
      `SELECT i.relname AS index_name,
              ix.indisunique AS is_unique,
              am.amname AS access_method,
              array_to_string(
                ARRAY(
                  SELECT a.attname
                  FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                  JOIN pg_attribute a
                    ON a.attrelid = t.oid AND a.attnum = k.attnum
                  ORDER BY k.ord
                ),
                ', '
              ) AS column_names
       FROM pg_class t
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_index ix ON ix.indrelid = t.oid
       JOIN pg_class i ON i.oid = ix.indexrelid
       JOIN pg_am am ON am.oid = i.relam
       WHERE n.nspname = $1 AND t.relname = $2`,
      [schema, tableName],
    )

    const indexes: DatabaseIndexMeta[] = idxRes.rows.map((raw) => {
      const row = raw as {
        index_name?: string
        is_unique?: boolean
        access_method?: string
        column_names?: string
      }
      return {
        name: String(row.index_name ?? 'idx'),
        columns: String(row.column_names ?? ''),
        type: normalizeIndexType(row.access_method),
        unique: Boolean(row.is_unique),
      }
    })

    let rowCount = 0
    let sizeLabel = '0 B'
    try {
      const statRes = await pool.query(
        `SELECT pg_total_relation_size(c.oid) AS total_bytes,
                GREATEST(c.reltuples::bigint, 0) AS est_rows
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = $1 AND c.relname = $2`,
        [schema, tableName],
      )
      const stat = statRes.rows[0] as
        | { total_bytes?: string | number; est_rows?: string | number }
        | undefined
      if (stat) {
        sizeLabel = formatBytesLabel(Number(stat.total_bytes ?? 0))
        rowCount = Number(stat.est_rows ?? 0)
      }
    } catch {
      // ignore size errors on views
    }

    return {
      connectionId,
      database: databaseName,
      tableName: table,
      rowCount,
      sizeLabel,
      collation: 'UTF8',
      columns,
      indexes,
      foreignKeys,
    }
  }

  async executeQuery(
    connectionId: string,
    query: string,
    options?: QueryExecuteOptions,
  ): Promise<QueryResult> {
    const trimmed = query.trim()
    if (!trimmed) {
      throw new Error('Query SQL kosong.')
    }

    const { pool } = this.getPoolForDatabase(connectionId, options?.database)
    const limit = Math.max(1, Math.min(options?.limit ?? 1000, 5000))
    const startedAt = performance.now()

    try {
      const res = await pool.query(trimmed)
      const rawFields = Array.isArray(res.fields) ? res.fields : []
      const rawRows = Array.isArray(res.rows) ? res.rows : []

      if (rawFields.length === 0 && rawRows.length === 0) {
        return {
          columns: [],
          rows: [],
          rowCount: 0,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          affectedRows: res.rowCount ?? 0,
        }
      }

      const columns =
        rawFields.length > 0
          ? rawFields.map((f) => f.name)
          : Object.keys(rawRows[0] ?? {})

      const truncated = rawRows.length > limit
      const sliced = truncated ? rawRows.slice(0, limit) : rawRows
      const rows = sliced.map((raw) => {
        const record = raw as Record<string, unknown>
        const mapped: Record<string, QueryCellValue> = {}
        for (const col of columns) {
          mapped[col] = normalizeCellValue(record[col])
        }
        return mapped
      })

      return {
        columns,
        rows,
        rowCount: rows.length,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        truncated,
        affectedRows: res.rowCount ?? rows.length,
      }
    } catch (error) {
      throw new Error(
        extractErrorMessage(error, 'Gagal mengeksekusi query PostgreSQL.'),
        { cause: error },
      )
    }
  }
}
