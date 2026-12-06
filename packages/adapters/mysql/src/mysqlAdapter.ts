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
import mysql, {
  type Connection,
  type ConnectionOptions,
  type Pool,
  type PoolConnection,
  type PoolOptions,
  type ResultSetHeader,
  type RowDataPacket,
} from 'mysql2/promise'

const SYSTEM_DATABASES = new Set([
  'information_schema',
  'mysql',
  'performance_schema',
  'sys',
  'metrics_schema',
  'inspection_schema',
])

export interface MysqlDriver {
  createConnection(options: ConnectionOptions): Promise<Connection>
  createPool(options: PoolOptions): Pool
}

export interface MysqlAdapterOptions {
  engine?: Extract<DatabaseEngineId, 'mysql' | 'mariadb'>
  driver?: MysqlDriver
  /**
   * Penyusun opsi koneksi alternatif. Dipakai adapter MariaDB
   * (`@datapro/adapter-mariadb`) untuk menambal default dialek MariaDB
   * (charset utf8mb4, `dateStrings`, `multipleStatements: false`).
   */
  buildConnectionOptions?: (config: ConnectionConfig) => ConnectionOptions
}

interface ActiveMysqlSession {
  config: ConnectionConfig
  pool: Pool
}

function quoteIdentifier(identifier: string): string {
  return `\`${identifier.replaceAll('`', '``')}\``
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
    return `<BLOB ${val.byteLength} bytes>`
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

function normalizeIndexType(rawType: string | undefined): DatabaseIndexMeta['type'] {
  const upper = (rawType ?? '').toUpperCase()
  if (upper === 'HASH') return 'HASH'
  if (upper === 'FULLTEXT') return 'FULLTEXT'
  return 'BTREE'
}

export function buildMysqlConnectionOptions(
  config: ConnectionConfig,
): ConnectionOptions {
  const options: ConnectionOptions = {
    host: config.host || '127.0.0.1',
    port: config.port > 0 ? config.port : 3306,
    user: config.username || 'root',
    password: config.password ?? '',
    database: config.database || undefined,
    connectTimeout: 10_000,
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: false,
  }

  if (config.ssl) {
    options.ssl = {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: config.sslOptions?.rejectUnauthorized ?? true,
      ...(config.sslOptions?.ca ? { ca: config.sslOptions.ca } : {}),
      ...(config.sslOptions?.cert ? { cert: config.sslOptions.cert } : {}),
      ...(config.sslOptions?.key ? { key: config.sslOptions.key } : {}),
    }
  }

  return options
}

function isResultSetHeader(value: unknown): value is ResultSetHeader {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'affectedRows' in (value as Record<string, unknown>)
  )
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const code = (error as { code?: string }).code
    return code ? `${code}: ${error.message}` : error.message
  }
  return fallback
}

export class MysqlAdapter implements DatabaseAdapter {
  readonly engine: DatabaseEngineId
  private readonly driver: MysqlDriver
  private readonly buildConnectionOptions: (
    config: ConnectionConfig,
  ) => ConnectionOptions
  private readonly sessions = new Map<string, ActiveMysqlSession>()

  constructor(options: MysqlAdapterOptions = {}) {
    this.engine = options.engine ?? 'mysql'
    this.driver = options.driver ?? {
      createConnection: (opts) => mysql.createConnection(opts),
      createPool: (opts) => mysql.createPool(opts),
    }
    this.buildConnectionOptions =
      options.buildConnectionOptions ?? buildMysqlConnectionOptions
  }

  private getSession(connectionId: string): ActiveMysqlSession {
    const session = this.sessions.get(connectionId)
    if (!session) {
      throw new Error(`Koneksi "${connectionId}" belum terhubung.`)
    }
    return session
  }

  private resolveTargetDatabase(
    session: ActiveMysqlSession,
    database?: string,
  ): string {
    const target = database?.trim() || session.config.database?.trim()
    if (!target) {
      throw new Error('Nama database target wajib ditentukan.')
    }
    return target
  }

  async testConnection(
    config: ConnectionConfig,
  ): Promise<ConnectionTestResult> {
    const startedAt = performance.now()
    let conn: Connection | null = null

    try {
      conn = await this.driver.createConnection(
        this.buildConnectionOptions(config),
      )
      const [verRows] = await conn.query<RowDataPacket[]>(
        'SELECT VERSION() AS version',
      )
      const rawVersion = String(verRows[0]?.version ?? 'MySQL')
      const serverVersion = rawVersion.toLowerCase().includes('mariadb')
        ? rawVersion
        : rawVersion.toLowerCase().includes('tidb')
          ? `TiDB (${rawVersion})`
          : `MySQL ${rawVersion}`

      let tableMsg = 'Handshake berhasil.'
      if (config.database?.trim()) {
        const [tblRows] = await conn.query<RowDataPacket[]>(
          `SHOW FULL TABLES FROM ${quoteIdentifier(config.database.trim())}`,
        )
        tableMsg = `Tersambung (${tblRows.length} tabel/view di "${config.database.trim()}").`
      }

      return {
        ok: true,
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
        serverVersion,
        message: tableMsg,
      }
    } catch (error) {
      return {
        ok: false,
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
        message: extractErrorMessage(error, 'Gagal terhubung ke server MySQL.'),
      }
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined)
      }
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    const existing = this.sessions.get(config.id)
    if (existing) {
      await existing.pool.end().catch(() => undefined)
      this.sessions.delete(config.id)
    }

    const baseOpts = this.buildConnectionOptions(config)
    const pool = this.driver.createPool({
      ...baseOpts,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0,
      multipleStatements: baseOpts.multipleStatements ?? true,
    })

    try {
      await pool.query('SELECT 1')
      this.sessions.set(config.id, { config, pool })
    } catch (error) {
      await pool.end().catch(() => undefined)
      throw new Error(
        extractErrorMessage(error, 'Gagal terhubung ke server MySQL.'),
        { cause: error },
      )
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const existing = this.sessions.get(connectionId)
    if (existing) {
      await existing.pool.end().catch(() => undefined)
      this.sessions.delete(connectionId)
    }
  }

  isConnected(connectionId: string): boolean {
    return this.sessions.has(connectionId)
  }

  async listDatabases(connectionId: string): Promise<string[]> {
    const session = this.getSession(connectionId)
    const [rows] = await session.pool.query<RowDataPacket[]>('SHOW DATABASES')
    const allNames = rows
      .map((row) => String(Object.values(row)[0] ?? ''))
      .filter((name) => name.length > 0)

    const configured = session.config.database?.trim()
    const userDatabases = allNames.filter(
      (name) =>
        !SYSTEM_DATABASES.has(name.toLowerCase()) ||
        (configured && name.toLowerCase() === configured.toLowerCase()),
    )

    if (configured && userDatabases.includes(configured)) {
      return [
        configured,
        ...userDatabases.filter((name) => name !== configured),
      ]
    }

    return userDatabases.length > 0 ? userDatabases : allNames
  }

  async listTables(
    connectionId: string,
    database?: string,
  ): Promise<DatabaseTableEntry[]> {
    const session = this.getSession(connectionId)
    const targetDb = this.resolveTargetDatabase(session, database)

    const [rows] = await session.pool.query<RowDataPacket[]>(
      `SHOW FULL TABLES FROM ${quoteIdentifier(targetDb)}`,
    )

    return rows.map((row) => {
      const vals = Object.values(row)
      const name = String(vals[0] ?? '')
      const rawType = String(vals[1] ?? 'BASE TABLE').toUpperCase()
      return {
        name,
        type: rawType.includes('VIEW') ? 'view' : 'table',
      }
    })
  }

  async getTableMetadata(
    connectionId: string,
    table: string,
    database?: string,
  ): Promise<TableMetadata> {
    const session = this.getSession(connectionId)
    const targetDb = this.resolveTargetDatabase(session, database)

    const [colRows] = await session.pool.query<RowDataPacket[]>(
      `SELECT
        COLUMN_NAME AS columnName,
        COLUMN_TYPE AS columnType,
        IS_NULLABLE AS isNullable,
        COLUMN_DEFAULT AS columnDefault,
        COLUMN_KEY AS columnKey,
        COLUMN_COMMENT AS columnComment
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION ASC`,
      [targetDb, table],
    )

    if (colRows.length === 0) {
      throw new Error(`Tabel "${targetDb}.${table}" tidak ditemukan.`)
    }

    const [fkRows] = await session.pool.query<RowDataPacket[]>(
      `SELECT
        kcu.CONSTRAINT_NAME AS constraintName,
        kcu.COLUMN_NAME AS columnName,
        kcu.REFERENCED_TABLE_NAME AS referencedTable,
        kcu.REFERENCED_COLUMN_NAME AS referencedColumn,
        rc.DELETE_RULE AS deleteRule
      FROM information_schema.KEY_COLUMN_USAGE kcu
      LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
        ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
        AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
        AND rc.TABLE_NAME = kcu.TABLE_NAME
      WHERE kcu.TABLE_SCHEMA = ?
        AND kcu.TABLE_NAME = ?
        AND kcu.REFERENCED_TABLE_NAME IS NOT NULL`,
      [targetDb, table],
    )

    const fkColumnSet = new Set(
      fkRows.map((fk) => String(fk.columnName ?? '')),
    )

    const columns: DatabaseColumnMeta[] = colRows.map((col) => {
      const name = String(col.columnName ?? '')
      const colKey = String(col.columnKey ?? '').toUpperCase()
      let key: DatabaseColumnMeta['key']
      if (colKey === 'PRI') key = 'PK'
      else if (fkColumnSet.has(name) || colKey === 'MUL') {
        key = fkColumnSet.has(name) ? 'FK' : undefined
      } else if (colKey === 'UNI') {
        key = 'UNI'
      }

      return {
        name,
        dataType: String(col.columnType ?? 'varchar(255)'),
        nullable: String(col.isNullable ?? 'YES').toUpperCase() === 'YES',
        defaultValue:
          col.columnDefault === null || col.columnDefault === undefined
            ? 'NULL'
            : String(col.columnDefault),
        key,
        comment: String(col.columnComment ?? ''),
      }
    })

    const [indexRows] = await session.pool.query<RowDataPacket[]>(
      `SHOW INDEX FROM ${quoteIdentifier(targetDb)}.${quoteIdentifier(table)}`,
    )

    const groupedIndexes = new Map<
      string,
      { cols: string[]; nonUnique: boolean; indexType: string }
    >()
    for (const idx of indexRows) {
      const idxName = String(idx.Key_name ?? '')
      if (!idxName) continue
      const existing = groupedIndexes.get(idxName) ?? {
        cols: [],
        nonUnique: Number(idx.Non_unique ?? 1) !== 0,
        indexType: String(idx.Index_type ?? 'BTREE'),
      }
      existing.cols.push(String(idx.Column_name ?? ''))
      groupedIndexes.set(idxName, existing)
    }

    const indexes: DatabaseIndexMeta[] = Array.from(
      groupedIndexes.entries(),
    ).map(([name, info]) => ({
      name,
      columns: info.cols.join(', '),
      type: !info.nonUnique ? 'UNIQUE' : normalizeIndexType(info.indexType),
      unique: !info.nonUnique,
    }))

    const foreignKeys: DatabaseForeignKeyMeta[] = fkRows.map((fk) => ({
      name: String(fk.constraintName ?? ''),
      column: String(fk.columnName ?? ''),
      referencesTable: String(fk.referencedTable ?? ''),
      referencesColumn: String(fk.referencedColumn ?? ''),
      onDelete: String(fk.deleteRule ?? 'RESTRICT'),
    }))

    const [statRows] = await session.pool.query<RowDataPacket[]>(
      `SELECT
        TABLE_ROWS AS tableRows,
        COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0) AS totalBytes,
        TABLE_COLLATION AS tableCollation
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
      [targetDb, table],
    )

    let rowCount = Number(statRows[0]?.tableRows ?? 0)
    const totalBytes = Number(statRows[0]?.totalBytes ?? 0)
    const collation = String(statRows[0]?.tableCollation ?? 'utf8mb4_unicode_ci')

    if (!Number.isFinite(rowCount) || rowCount === 0) {
      try {
        const [cntRows] = await session.pool.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS cnt FROM ${quoteIdentifier(targetDb)}.${quoteIdentifier(table)}`,
        )
        rowCount = Number(cntRows[0]?.cnt ?? 0)
      } catch {
        rowCount = 0
      }
    }

    return {
      connectionId,
      database: targetDb,
      tableName: table,
      rowCount,
      sizeLabel: formatBytesLabel(totalBytes),
      collation,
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
    const session = this.getSession(connectionId)
    const trimmed = query.trim()
    if (!trimmed) {
      throw new Error('Perintah SQL tidak boleh kosong.')
    }

    const limit = Math.max(1, Math.min(options?.limit ?? 1000, 5000))
    const targetDb = options?.database?.trim() || session.config.database?.trim()
    const startedAt = performance.now()

    let conn: PoolConnection | null = null
    try {
      conn = await session.pool.getConnection()
      if (targetDb) {
        await conn.query(`USE ${quoteIdentifier(targetDb)}`)
      }

      const [rawResult] = await conn.query(trimmed)

      let selectedRows: RowDataPacket[] = []
      let affectedRows = 0

      if (isResultSetHeader(rawResult)) {
        affectedRows = rawResult.affectedRows
      } else if (Array.isArray(rawResult)) {
        // Could be RowDataPacket[] (single SELECT) or mixed array from multipleStatements
        const firstItem = rawResult[0]
        if (Array.isArray(firstItem) || isResultSetHeader(firstItem)) {
          for (const part of rawResult) {
            if (isResultSetHeader(part)) {
              affectedRows += part.affectedRows
            } else if (Array.isArray(part)) {
              selectedRows = part as RowDataPacket[]
            }
          }
        } else {
          selectedRows = rawResult as RowDataPacket[]
        }
      }

      const truncated = selectedRows.length > limit
      const sliced = truncated ? selectedRows.slice(0, limit) : selectedRows

      const columns =
        sliced.length > 0 ? Object.keys(sliced[0] as Record<string, unknown>) : []
      const rows: Array<Record<string, QueryCellValue>> = sliced.map((row) => {
        const mapped: Record<string, QueryCellValue> = {}
        for (const col of columns) {
          mapped[col] = normalizeCellValue(
            (row as Record<string, unknown>)[col],
          )
        }
        return mapped
      })

      return {
        columns,
        rows,
        rowCount: rows.length,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        truncated,
        affectedRows,
      }
    } catch (error) {
      throw new Error(
        extractErrorMessage(error, 'Gagal mengeksekusi query MySQL.'),
        { cause: error },
      )
    } finally {
      if (conn) {
        conn.release()
      }
    }
  }
}
