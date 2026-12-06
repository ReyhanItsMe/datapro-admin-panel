import fs from 'node:fs'
import path from 'node:path'
import type {
  ConnectionConfig,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseColumnMeta,
  DatabaseForeignKeyMeta,
  DatabaseIndexMeta,
  DatabaseTableEntry,
  QueryCellValue,
  QueryExecuteOptions,
  QueryResult,
  TableMetadata,
} from '@datapro/contracts'
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'

let sqlJsPromise: Promise<SqlJsStatic> | null = null

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs()
  }
  return sqlJsPromise
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`
}

function normalizeCellValue(val: unknown): QueryCellValue {
  if (val === null || val === undefined) return null
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return val
  }
  if (val instanceof Uint8Array) {
    return `<BLOB ${val.byteLength} bytes>`
  }
  return String(val)
}

function mightMutateDatabase(sql: string): boolean {
  return /\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP|TRUNCATE|VACUUM|PRAGMA\s+\w+\s*=)\b/i.test(
    sql,
  )
}

function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export interface SqliteAdapterOptions {
  baseDir?: string
}

interface ActiveSqliteSession {
  db: Database
  resolvedPath: string
}

export class SqliteAdapter implements DatabaseAdapter {
  readonly engine = 'sqlite' as const
  private readonly baseDir: string
  private readonly sessions = new Map<string, ActiveSqliteSession>()

  constructor(options: SqliteAdapterOptions = {}) {
    this.baseDir = options.baseDir ?? process.cwd()
  }

  resolveFilePath(filePath: string | undefined): string {
    const cleaned = (filePath ?? '').trim()
    if (!cleaned) {
      throw new Error('Path file SQLite tidak boleh kosong.')
    }
    return path.isAbsolute(cleaned)
      ? cleaned
      : path.resolve(this.baseDir, cleaned)
  }

  private async openDatabaseFromDisk(resolvedPath: string): Promise<Database> {
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`File SQLite tidak ditemukan: ${resolvedPath}`)
    }
    const stat = fs.statSync(resolvedPath)
    if (!stat.isFile()) {
      throw new Error(`Path bukan sebuah file: ${resolvedPath}`)
    }

    const SQL = await getSqlJs()
    const fileBuffer = fs.readFileSync(resolvedPath)
    return fileBuffer.byteLength > 0
      ? new SQL.Database(fileBuffer)
      : new SQL.Database()
  }

  private persistDatabaseToDisk(session: ActiveSqliteSession): void {
    const exported = session.db.export()
    fs.mkdirSync(path.dirname(session.resolvedPath), { recursive: true })
    fs.writeFileSync(session.resolvedPath, Buffer.from(exported))
  }

  async testConnection(config: ConnectionConfig): Promise<ConnectionTestResult> {
    const startedAt = performance.now()
    let db: Database | null = null
    try {
      const resolvedPath = this.resolveFilePath(config.filePath)
      db = await this.openDatabaseFromDisk(resolvedPath)
      const versionRes = db.exec('SELECT sqlite_version() AS version')
      const version = String(versionRes[0]?.values?.[0]?.[0] ?? '3.x')
      const tableCountRes = db.exec(
        "SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'",
      )
      const tableCount = Number(tableCountRes[0]?.values?.[0]?.[0] ?? 0)
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt))

      return {
        ok: true,
        latencyMs,
        serverVersion: `SQLite ${version}`,
        message: `File valid (${tableCount} tabel/view ditemukan).`,
      }
    } catch (error) {
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt))
      return {
        ok: false,
        latencyMs,
        message:
          error instanceof Error
            ? error.message
            : 'Gagal membuka file database SQLite.',
      }
    } finally {
      db?.close()
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    const existing = this.sessions.get(config.id)
    if (existing) {
      existing.db.close()
      this.sessions.delete(config.id)
    }

    const resolvedPath = this.resolveFilePath(config.filePath)
    const db = await this.openDatabaseFromDisk(resolvedPath)
    // Validasi awal agar file korup langsung terdeteksi saat connect
    db.exec('SELECT sqlite_version()')
    this.sessions.set(config.id, { db, resolvedPath })
  }

  async disconnect(connectionId: string): Promise<void> {
    const session = this.sessions.get(connectionId)
    if (!session) return
    try {
      this.persistDatabaseToDisk(session)
    } finally {
      session.db.close()
      this.sessions.delete(connectionId)
    }
  }

  isConnected(connectionId: string): boolean {
    return this.sessions.has(connectionId)
  }

  private getActiveSession(connectionId: string): ActiveSqliteSession {
    const session = this.sessions.get(connectionId)
    if (!session) {
      throw new Error(
        `Koneksi SQLite "${connectionId}" belum terhubung. Hubungkan terlebih dahulu.`,
      )
    }
    return session
  }

  async listDatabases(connectionId: string): Promise<string[]> {
    const { db } = this.getActiveSession(connectionId)
    const result = db.exec('PRAGMA database_list')
    const rows = result[0]?.values ?? []
    const names = rows
      .map((row) => String(row[1] ?? '').trim())
      .filter(Boolean)
    return names.length > 0 ? names : ['main']
  }

  async listTables(connectionId: string): Promise<DatabaseTableEntry[]> {
    const { db } = this.getActiveSession(connectionId)
    const result = db.exec(
      "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY type ASC, name ASC",
    )
    const rows = result[0]?.values ?? []
    return rows.map((row) => ({
      name: String(row[0] ?? ''),
      type: row[1] === 'view' ? 'view' : 'table',
    }))
  }

  async getTableMetadata(
    connectionId: string,
    table: string,
    database = 'main',
  ): Promise<TableMetadata> {
    const session = this.getActiveSession(connectionId)
    const { db, resolvedPath } = session
    const quotedTable = quoteIdentifier(table)

    const colRes = db.exec(`PRAGMA table_info(${quotedTable})`)
    const fkRes = db.exec(`PRAGMA foreign_key_list(${quotedTable})`)
    const idxRes = db.exec(`PRAGMA index_list(${quotedTable})`)
    const countRes = db.exec(`SELECT COUNT(*) FROM ${quotedTable}`)

    const fkColumnSet = new Set(
      (fkRes[0]?.values ?? []).map((row) => String(row[3] ?? '')),
    )

    const uniqueSingleColumnSet = new Set<string>()
    const indexes: DatabaseIndexMeta[] = []
    for (const row of idxRes[0]?.values ?? []) {
      const idxName = String(row[1] ?? '')
      const isUnique = Number(row[2] ?? 0) === 1
      const infoRes = db.exec(`PRAGMA index_info(${quoteIdentifier(idxName)})`)
      const cols = (infoRes[0]?.values ?? [])
        .map((r) => String(r[2] ?? ''))
        .filter(Boolean)
      if (isUnique && cols.length === 1) {
        uniqueSingleColumnSet.add(cols[0])
      }
      indexes.push({
        name: idxName,
        columns: cols.join(', '),
        type: isUnique ? 'UNIQUE' : 'BTREE',
        unique: isUnique,
      })
    }

    const columns: DatabaseColumnMeta[] = (colRes[0]?.values ?? []).map((row) => {
      const name = String(row[1] ?? '')
      const dataType = String(row[2] ?? 'TEXT') || 'TEXT'
      const notNull = Number(row[3] ?? 0) === 1
      const defaultVal =
        row[4] === null || row[4] === undefined ? '' : String(row[4])
      const isPk = Number(row[5] ?? 0) > 0

      const key: DatabaseColumnMeta['key'] = isPk
        ? 'PK'
        : fkColumnSet.has(name)
          ? 'FK'
          : uniqueSingleColumnSet.has(name)
            ? 'UNI'
            : undefined

      return {
        name,
        dataType,
        nullable: !notNull && !isPk,
        defaultValue: defaultVal,
        key,
        comment: '',
      }
    })

    const foreignKeys: DatabaseForeignKeyMeta[] = (fkRes[0]?.values ?? []).map(
      (row, index) => ({
        name: `fk_${table}_${index + 1}`,
        column: String(row[3] ?? ''),
        referencesTable: String(row[2] ?? ''),
        referencesColumn: String(row[4] ?? ''),
        onDelete: String(row[6] ?? 'NO ACTION'),
      }),
    )

    const fileBytes = fs.existsSync(resolvedPath)
      ? fs.statSync(resolvedPath).size
      : 0

    return {
      connectionId,
      database,
      tableName: table,
      rowCount: Number(countRes[0]?.values?.[0]?.[0] ?? 0),
      sizeLabel: formatBytesLabel(fileBytes),
      collation: 'UTF-8 (SQLite)',
      columns,
      indexes,
      foreignKeys,
    }
  }

  async executeQuery(
    connectionId: string,
    query: string,
    options: QueryExecuteOptions = {},
  ): Promise<QueryResult> {
    const session = this.getActiveSession(connectionId)
    const maxRows = Math.max(1, options.limit ?? 500)
    const startedAt = performance.now()

    const results = session.db.exec(query)
    if (session.db.getRowsModified() > 0 || mightMutateDatabase(query)) {
      this.persistDatabaseToDisk(session)
    }

    const durationMs = Math.max(1, Math.round(performance.now() - startedAt))
    const lastResult = results[results.length - 1]
    if (!lastResult) {
      // Query baca (SELECT/PRAGMA/EXPLAIN) tanpa hasil harus menghasilkan
      // result-set kosong, bukan baris ringkasan DML.
      if (!mightMutateDatabase(query)) {
        return {
          columns: [],
          rows: [],
          rowCount: 0,
          durationMs,
          truncated: false,
        }
      }
      return {
        columns: ['status', 'rows_modified'],
        rows: [
          {
            status: 'OK',
            rows_modified: session.db.getRowsModified(),
          },
        ],
        rowCount: session.db.getRowsModified(),
        durationMs,
        truncated: false,
      }
    }

    const truncated = lastResult.values.length > maxRows
    const slicedValues = truncated
      ? lastResult.values.slice(0, maxRows)
      : lastResult.values

    const rows = slicedValues.map((tuple) => {
      const rowObj: Record<string, QueryCellValue> = {}
      lastResult.columns.forEach((colName, idx) => {
        rowObj[colName] = normalizeCellValue(tuple[idx])
      })
      return rowObj
    })

    return {
      columns: lastResult.columns,
      rows,
      rowCount: rows.length,
      durationMs,
      truncated,
    }
  }
}

export async function createSqliteDatabaseFile(
  targetPath: string,
  withSampleData = false,
): Promise<string> {
  const resolved = path.resolve(targetPath)
  fs.mkdirSync(path.dirname(resolved), { recursive: true })

  const SQL = await getSqlJs()
  const db = new SQL.Database()
  try {
    if (withSampleData) {
      db.run(`
        CREATE TABLE users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL DEFAULT 'student',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE courses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          code TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          credits INTEGER NOT NULL DEFAULT 3
        );
        CREATE TABLE enrollments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
          grade TEXT
        );
        INSERT INTO users (full_name, email, role) VALUES
          ('Reyhan Pratama', 'reyhan@datapro.local', 'admin'),
          ('Siti Nurhaliza', 'siti@sekolah.sch.id', 'student'),
          ('Budi Santoso', 'budi@sekolah.sch.id', 'teacher');
        INSERT INTO courses (code, title, credits) VALUES
          ('RPL-101', 'Basis Data Relasional', 4),
          ('RPL-202', 'Pemrograman Web Lanjut', 3);
        INSERT INTO enrollments (user_id, course_id, grade) VALUES
          (2, 1, 'A'),
          (2, 2, 'A-');
      `)
    } else {
      db.run('PRAGMA user_version = 1;')
    }

    const binary = db.export()
    fs.writeFileSync(resolved, Buffer.from(binary))
    return resolved
  } finally {
    db.close()
  }
}
