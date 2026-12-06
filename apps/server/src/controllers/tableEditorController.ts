import type { DatabaseColumnMeta, DatabaseEngineId } from '@datapro/contracts'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { connectionService } from '../services/connectionService.js'
import { queryHistoryService } from '../services/queryHistoryService.js'
import {
  assertSqlEngine,
  quoteIdentifier,
  quoteQualifiedTable,
  sqlStringLiteral,
  usesBackslashEscapes,
} from '../utils/sqlIdentifier.js'

const databaseQuery = z.object({
  database: z.string().trim().max(128).optional(),
})

const valueRecord = z.record(z.string().min(1).max(128), z.unknown())

const insertRowSchema = z.object({
  values: valueRecord.refine((values) => Object.keys(values).length > 0, {
    message: 'Minimal satu kolom harus diisi.',
  }),
  database: z.string().trim().max(128).optional(),
})

const rowKeySchema = z
  .record(z.string().min(1).max(128), z.union([z.string(), z.number(), z.null()]))
  .refine((key) => Object.keys(key).length > 0, {
    message: 'Kunci baris (primary key) wajib diisi.',
  })

const updateRowSchema = z.object({
  key: rowKeySchema,
  values: valueRecord.refine((values) => Object.keys(values).length > 0, {
    message: 'Tidak ada kolom yang diubah.',
  }),
  database: z.string().trim().max(128).optional(),
})

const deleteRowSchema = z.object({
  key: rowKeySchema,
  database: z.string().trim().max(128).optional(),
})

const truncateSchema = z.object({
  database: z.string().trim().max(128).optional(),
  confirm: z.boolean().optional().default(false),
})

const addColumnSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nama kolom wajib diisi')
    .max(64)
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Nama kolom hanya boleh huruf, angka, dan garis bawah'),
  dataType: z.string().trim().min(1, 'Tipe data wajib diisi').max(64),
  nullable: z.boolean().optional().default(true),
  defaultValue: z.string().trim().max(128).optional(),
  database: z.string().trim().max(128).optional(),
})

const alterColumnSchema = z
  .object({
    newName: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Nama kolom baru tidak valid')
      .optional(),
    dataType: z.string().trim().min(1).max(64).optional(),
    nullable: z.boolean().optional(),
    database: z.string().trim().max(128).optional(),
  })
  .refine(
    (value) =>
      value.newName !== undefined ||
      value.dataType !== undefined ||
      value.nullable !== undefined,
    { message: 'Tidak ada perubahan kolom yang diminta.' },
  )

export interface MutationOutcome {
  sql: string
  affectedRows: number
}

/** Mengubah nilai JS menjadi literal SQL yang aman untuk engine terkait. */
export function toSqlLiteral(
  engine: DatabaseEngineId | string,
  value: unknown,
): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL'
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (typeof value === 'string') {
    return sqlStringLiteral(value, { escapeBackslash: usesBackslashEscapes(engine) })
  }
  return sqlStringLiteral(JSON.stringify(value), {
    escapeBackslash: usesBackslashEscapes(engine),
  })
}

/** Membangun klausa WHERE dari kunci baris (identifier tervalidasi pemanggil). */
export function buildKeyClause(
  engine: DatabaseEngineId | string,
  key: Record<string, unknown>,
): string {
  const parts = Object.entries(key).map(([column, value]) =>
    value === null
      ? `${quoteIdentifier(engine, column)} IS NULL`
      : `${quoteIdentifier(engine, column)} = ${toSqlLiteral(engine, value)}`,
  )
  if (parts.length === 0) {
    throw AppError.badRequest('Kunci baris wajib diisi.')
  }
  return parts.join(' AND ')
}

function assertKnownColumns(
  columns: DatabaseColumnMeta[],
  requested: string[],
): void {
  const known = new Set(columns.map((column) => column.name))
  const unknown = requested.filter((column) => !known.has(column))
  if (unknown.length > 0) {
    throw AppError.badRequest(
      `Kolom tidak dikenal pada tabel ini: ${unknown.join(', ')}.`,
    )
  }
}

function affectedRowsFrom(result: {
  rowCount: number
  affectedRows?: number
  rows?: Array<Record<string, unknown>>
}): number {
  if (typeof result.affectedRows === 'number') return result.affectedRows
  const fromRows = result.rows?.[0]?.rows_modified
  if (typeof fromRows === 'number') return fromRows
  return result.rowCount
}

/**
 * Table Editor API — DML/DDL aman untuk engine SQL.
 *
 * Berbeda dari `POST /connections/:id/query` (raw SQL), endpoint di sini
 * memvalidasi kolom terhadap metadata tabel dan meng-quote identifier sesuai
 * dialek engine, sehingga UI tidak perlu merakit SQL sendiri.
 */
export function registerTableEditorController(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
): void {
  const requireAuth = createAuthPreHandler(getConfig)

  const resolve = (config: RuntimeConfig, connectionId: string) => {
    const { adapter, record } = connectionService.getConnectedAdapter(
      config,
      connectionId,
    )
    const engine = assertSqlEngine(record.engine)
    return { adapter, record, engine }
  }

  const recordHistory = (
    config: RuntimeConfig,
    params: {
      connectionId: string
      connectionName: string
      engine: DatabaseEngineId
      database?: string
      sql: string
      affectedRows: number
    },
  ) => {
    queryHistoryService.record(config, {
      connectionId: params.connectionId,
      connectionName: params.connectionName,
      engine: params.engine,
      database: params.database,
      sqlText: params.sql,
      durationMs: 0,
      rowCount: params.affectedRows,
      ok: true,
    })
  }

  app.post<{ Params: { id: string; table: string } }>(
    '/api/v1/connections/:id/tables/:table/rows',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = insertRowSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Data baris baru tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      const columns = Object.keys(parsed.data.values)
      assertKnownColumns(metadata.columns, columns)

      const tableRef = quoteQualifiedTable(engine, metadata.tableName, parsed.data.database)
      const sql = `INSERT INTO ${tableRef} (${columns
        .map((column) => quoteIdentifier(engine, column))
        .join(', ')}) VALUES (${columns
        .map((column) => toSqlLiteral(engine, parsed.data.values[column]))
        .join(', ')});`

      const result = await adapter.executeQuery(request.params.id, sql, {
        database: parsed.data.database,
      })
      const affectedRows = affectedRowsFrom(result)
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows,
      })

      return reply.status(201).ok({ sql, affectedRows })
    },
  )

  app.patch<{ Params: { id: string; table: string } }>(
    '/api/v1/connections/:id/tables/:table/rows',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = updateRowSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Data pembaruan baris tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      const valueColumns = Object.keys(parsed.data.values)
      assertKnownColumns(metadata.columns, [
        ...valueColumns,
        ...Object.keys(parsed.data.key),
      ])
      if (valueColumns.length === 0) {
        throw AppError.badRequest('Tidak ada kolom yang diubah.')
      }

      const tableRef = quoteQualifiedTable(
        engine,
        metadata.tableName,
        parsed.data.database,
      )
      const assignments = valueColumns
        .map(
          (column) =>
            `${quoteIdentifier(engine, column)} = ${toSqlLiteral(engine, parsed.data.values[column])}`,
        )
        .join(', ')
      const whereSql = buildKeyClause(engine, parsed.data.key)
      const sql = `UPDATE ${tableRef} SET ${assignments} WHERE ${whereSql};`

      const result = await adapter.executeQuery(request.params.id, sql, {
        database: parsed.data.database,
      })
      const affectedRows = affectedRowsFrom(result)
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows,
      })

      return reply.ok({ sql, affectedRows })
    },
  )

  app.delete<{ Params: { id: string; table: string } }>(
    '/api/v1/connections/:id/tables/:table/rows',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = deleteRowSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Kunci baris tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      assertKnownColumns(metadata.columns, Object.keys(parsed.data.key))

      const tableRef = quoteQualifiedTable(
        engine,
        metadata.tableName,
        parsed.data.database,
      )
      const sql = `DELETE FROM ${tableRef} WHERE ${buildKeyClause(engine, parsed.data.key)};`

      const result = await adapter.executeQuery(request.params.id, sql, {
        database: parsed.data.database,
      })
      const affectedRows = affectedRowsFrom(result)
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows,
      })

      return reply.ok({ sql, affectedRows })
    },
  )

  app.post<{ Params: { id: string; table: string } }>(
    '/api/v1/connections/:id/tables/:table/truncate',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = truncateSchema.safeParse(request.body)
      if (!parsed.success || parsed.data.confirm !== true) {
        return reply.fail(
          AppError.badRequest(
            'Konfirmasi wajib dikirim untuk mengosongkan tabel.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      const tableRef = quoteQualifiedTable(
        engine,
        metadata.tableName,
        parsed.data.database,
      )
      const sql =
        engine === 'sqlite'
          ? `DELETE FROM ${tableRef};`
          : `TRUNCATE TABLE ${tableRef};`

      const result = await adapter.executeQuery(request.params.id, sql, {
        database: parsed.data.database,
      })
      const affectedRows = affectedRowsFrom(result)
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows,
      })

      return reply.ok({ sql, affectedRows })
    },
  )

  app.post<{ Params: { id: string; table: string } }>(
    '/api/v1/connections/:id/tables/:table/columns',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = addColumnSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Definisi kolom baru tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      if (
        metadata.columns.some(
          (column) => column.name.toLowerCase() === parsed.data.name.toLowerCase(),
        )
      ) {
        throw AppError.conflict(
          `Kolom "${parsed.data.name}" sudah ada pada tabel ${metadata.tableName}.`,
        )
      }

      const tableRef = quoteQualifiedTable(
        engine,
        metadata.tableName,
        parsed.data.database,
      )
      const defaultPart = parsed.data.defaultValue
        ? ` DEFAULT ${parsed.data.defaultValue}`
        : ''
      const sql = `ALTER TABLE ${tableRef} ADD COLUMN ${quoteIdentifier(engine, parsed.data.name)} ${parsed.data.dataType} ${parsed.data.nullable ? 'NULL' : 'NOT NULL'}${defaultPart};`

      await adapter.executeQuery(request.params.id, sql, {
        database: parsed.data.database,
      })
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows: 1,
      })

      return reply.status(201).ok({ sql, affectedRows: 1 })
    },
  )

  app.patch<{ Params: { id: string; table: string; column: string } }>(
    '/api/v1/connections/:id/tables/:table/columns/:column',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = alterColumnSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Perubahan kolom tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      const current = metadata.columns.find(
        (column) => column.name === request.params.column,
      )
      if (!current) {
        throw AppError.notFound(
          `Kolom "${request.params.column}" tidak ditemukan pada tabel ${metadata.tableName}.`,
        )
      }

      const tableRef = quoteQualifiedTable(
        engine,
        metadata.tableName,
        parsed.data.database,
      )
      const statements: string[] = []

      if (
        parsed.data.newName &&
        parsed.data.newName.toLowerCase() !== current.name.toLowerCase()
      ) {
        statements.push(
          `ALTER TABLE ${tableRef} RENAME COLUMN ${quoteIdentifier(engine, current.name)} TO ${quoteIdentifier(engine, parsed.data.newName)};`,
        )
      }

      if (parsed.data.dataType || parsed.data.nullable !== undefined) {
        const targetName = parsed.data.newName ?? current.name
        const nextType = parsed.data.dataType ?? current.dataType
        const nextNullable = parsed.data.nullable ?? current.nullable
        if (engine === 'postgresql') {
          if (parsed.data.dataType) {
            statements.push(
              `ALTER TABLE ${tableRef} ALTER COLUMN ${quoteIdentifier(engine, targetName)} TYPE ${nextType};`,
            )
          }
          if (parsed.data.nullable !== undefined) {
            statements.push(
              `ALTER TABLE ${tableRef} ALTER COLUMN ${quoteIdentifier(engine, targetName)} ${nextNullable ? 'DROP NOT NULL' : 'SET NOT NULL'};`,
            )
          }
        } else if (engine === 'mysql' || engine === 'mariadb') {
          const defaultPart = current.defaultValue
            ? ` DEFAULT ${current.defaultValue}`
            : ''
          statements.push(
            `ALTER TABLE ${tableRef} MODIFY COLUMN ${quoteIdentifier(engine, targetName)} ${nextType} ${nextNullable ? 'NULL' : 'NOT NULL'}${defaultPart};`,
          )
        } else {
          statements.push(
            `-- SQLite tidak mendukung perubahan tipe/constraint kolom langsung.`,
          )
        }
      }

      const executed: string[] = []
      for (const statement of statements) {
        if (statement.startsWith('--')) continue
        await adapter.executeQuery(request.params.id, statement, {
          database: parsed.data.database,
        })
        executed.push(statement)
      }

      const sql =
        executed.length > 0
          ? executed.join('\n')
          : statements.join('\n') ||
            '-- Tidak ada perubahan yang perlu dijalankan.'
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows: executed.length,
      })

      return reply.ok({ sql, affectedRows: executed.length })
    },
  )

  app.delete<{ Params: { id: string; table: string; column: string } }>(
    '/api/v1/connections/:id/tables/:table/columns/:column',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = databaseQuery.safeParse(request.query ?? {})
      if (!parsed.success) {
        return reply.fail(AppError.badRequest('Parameter database tidak valid.'))
      }

      const config = getConfig()
      const { adapter, record, engine } = resolve(config, request.params.id)
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        parsed.data.database,
      )
      const target = metadata.columns.find(
        (column) => column.name === request.params.column,
      )
      if (!target) {
        throw AppError.notFound(
          `Kolom "${request.params.column}" tidak ditemukan pada tabel ${metadata.tableName}.`,
        )
      }
      if (metadata.columns.length <= 1) {
        throw AppError.conflict(
          'Kolom terakhir tidak dapat dihapus. Hapus tabel bila memang tidak diperlukan.',
        )
      }

      const tableRef = quoteQualifiedTable(
        engine,
        metadata.tableName,
        parsed.data.database,
      )
      const sql = `ALTER TABLE ${tableRef} DROP COLUMN ${quoteIdentifier(engine, target.name)};`

      await adapter.executeQuery(request.params.id, sql, {
        database: parsed.data.database,
      })
      recordHistory(config, {
        connectionId: request.params.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sql,
        affectedRows: 1,
      })

      return reply.ok({ sql, affectedRows: 1 })
    },
  )
}
