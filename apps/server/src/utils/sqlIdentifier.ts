import type { DatabaseEngineId } from '@datapro/contracts'
import { SQL_ENGINES, isSqlEngine } from '@datapro/shared'
import { AppError } from '../errors/appError.js'

/**
 * Daftar engine SQL berasal dari `@datapro/shared` supaya server & web
 * memakai sumber kebenaran yang sama.
 */
export { SQL_ENGINES }

export type SqlEngineId = (typeof SQL_ENGINES)[number]

// eslint-disable-next-line no-control-regex -- sengaja mendeteksi karakter kontrol
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

export function supportsSqlIdentifiers(
  engine: DatabaseEngineId | string,
): engine is SqlEngineId {
  return isSqlEngine(engine)
}

export function assertSqlEngine(
  engine: DatabaseEngineId | string,
): SqlEngineId {
  if (!supportsSqlIdentifiers(engine)) {
    throw AppError.badRequest(
      `Engine "${engine}" tidak mendukung operasi SQL terstruktur. Gunakan editor query untuk engine ini.`,
    )
  }
  return engine
}

/**
 * Quote identifier sesuai dialek engine:
 * - MySQL/MariaDB → `` `nama` `` (backtick, backtick internal digandakan)
 * - PostgreSQL/SQLite → `"nama"` (kutip ganda internal digandakan)
 *
 * Identifier kosong atau mengandung karakter kontrol ditolak agar tidak bisa
 * dipakai menyusun query bertingkat.
 */
export function quoteIdentifier(
  engine: DatabaseEngineId | string,
  identifier: string,
): string {
  const sqlEngine = assertSqlEngine(engine)
  const name = identifier.trim()
  if (name.length === 0) {
    throw AppError.badRequest('Nama identifier SQL tidak boleh kosong.')
  }
  if (CONTROL_CHARS.test(name)) {
    throw AppError.badRequest(
      'Nama identifier SQL mengandung karakter kontrol yang tidak diizinkan.',
    )
  }

  if (sqlEngine === 'mysql' || sqlEngine === 'mariadb') {
    return `\`${name.replace(/`/g, '``')}\``
  }
  return `"${name.replace(/"/g, '""')}"`
}

/**
 * Quote nama tabel, opsional dengan kualifikasi database/schema.
 * SQLite tidak mendukung kualifikasi; PostgreSQL memperlakukan `database`
 * sebagai nama schema.
 */
export function quoteQualifiedTable(
  engine: DatabaseEngineId | string,
  table: string,
  database?: string,
): string {
  const quotedTable = quoteIdentifier(engine, table)
  const trimmedDatabase = database?.trim()
  if (!trimmedDatabase) return quotedTable
  if (engine === 'sqlite') return quotedTable
  return `${quoteIdentifier(engine, trimmedDatabase)}.${quotedTable}`
}

/**
 * Literal string SQL aman: kutip tunggal digandakan (`` '`` → ``''``).
 * Nilai `null`/`undefined` menjadi `NULL`.
 *
 * `escapeBackslash` diaktifkan untuk MySQL/MariaDB yang memperlakukan `\`
 * sebagai karakter escape di dalam string literal.
 */
export function sqlStringLiteral(
  value: string | number | boolean | null | undefined,
  options: { escapeBackslash?: boolean } = {},
): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL'
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  const escapedQuotes = value.replace(/'/g, "''")
  const escaped = options.escapeBackslash
    ? escapedQuotes.replace(/\\/g, '\\\\')
    : escapedQuotes
  return `'${escaped}'`
}

/** `true` bila engine memerlukan escape backslash pada literal string. */
export function usesBackslashEscapes(engine: DatabaseEngineId | string): boolean {
  return engine === 'mysql' || engine === 'mariadb'
}

/** Klien paginasi: `LIMIT n OFFSET m` berlaku untuk SQLite, MySQL, dan PostgreSQL. */
export function buildLimitOffset(page: number, pageSize: number): string {
  const safePage = Math.max(1, Math.floor(page))
  const safePageSize = Math.max(1, Math.floor(pageSize))
  return `LIMIT ${safePageSize} OFFSET ${(safePage - 1) * safePageSize}`
}
