import type { DatabaseColumnMeta } from '@datapro/contracts'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@datapro/shared'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { connectionService } from '../services/connectionService.js'
import { queryHistoryService } from '../services/queryHistoryService.js'
import {
  assertSqlEngine,
  buildLimitOffset,
  quoteQualifiedTable,
  quoteIdentifier,
  sqlStringLiteral,
  usesBackslashEscapes,
} from '../utils/sqlIdentifier.js'

const tableRowsQuerySchema = z.object({
  database: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).max(100_000).optional().default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .optional()
    .default(DEFAULT_PAGE_SIZE),
  sortBy: z.string().trim().max(128).optional(),
  sortDir: z.enum(['asc', 'desc']).optional().default('asc'),
  /** Pola pencarian (semantik `LIKE`) yang diterapkan ke kolom teks. */
  search: z.string().max(200).optional(),
})

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
})

const historyBodySchema = z.object({
  sqlText: z.string().trim().min(1).max(20_000),
  database: z.string().trim().optional(),
  durationMs: z.number().min(0).max(3_600_000).optional().default(0),
  rowCount: z.number().int().min(0).optional().default(0),
  ok: z.boolean().optional().default(true),
  errorMessage: z.string().max(2000).optional(),
})

/** Kolom yang dianggap dapat dicari memakai `LIKE`. */
const TEXT_TYPE_PATTERN =
  /(char|text|clob|string|json|uuid|enum|citext|bpchar|varchar|nvarchar)/i

export interface ColumnEndpointEntry extends DatabaseColumnMeta {
  indexed: boolean
  unique: boolean
  primaryKey: boolean
}

export function buildColumnEntries(
  columns: DatabaseColumnMeta[],
  indexes: Array<{ columns: string; unique: boolean }>,
): ColumnEndpointEntry[] {
  return columns.map((column) => {
    const indexColumns = indexes.filter((index) =>
      index.columns
        .split(',')
        .map((part) => part.trim().replace(/["'`]/g, ''))
        .includes(column.name),
    )
    return {
      ...column,
      primaryKey: column.key === 'PK',
      indexed: indexColumns.length > 0,
      unique: indexColumns.some((index) => index.unique),
    }
  })
}

/**
 * Endpoint kompatibilitas PRD §14 yang belum tersedia pada route utama:
 * - `GET /connections/:id/query/history` (dipakai `queryService.getHistory` di web)
 * - `GET /connections/:id/databases/:database/metadata`
 * - `GET /connections/:id/tables/:table/columns`
 * - `GET /connections/:id/tables/:table/rows`
 */
export function registerPrdCompatibilityController(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
): void {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get<{ Params: { id: string }; Querystring: { limit?: string } }>(
    '/api/v1/connections/:id/query/history',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = historyQuerySchema.safeParse(request.query ?? {})
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest('Parameter riwayat query tidak valid.'),
        )
      }

      const all = queryHistoryService.list(getConfig())
      const data = all
        .filter((entry) => entry.connectionId === request.params.id)
        .slice(0, parsed.data.limit)

      return reply.ok(data, { total: all.filter((e) => e.connectionId === request.params.id).length })
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/query/history',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const parsed = historyBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Data riwayat query tidak valid.',
          ),
        )
      }

      const record = connectionService.getRecord(config, request.params.id)
      if (!record) throw AppError.notFound('Profil koneksi tidak ditemukan.')

      const created = queryHistoryService.record(config, {
        connectionId: record.id,
        connectionName: record.name,
        engine: record.engine,
        database: parsed.data.database,
        sqlText: parsed.data.sqlText,
        durationMs: parsed.data.durationMs,
        rowCount: parsed.data.rowCount,
        ok: parsed.data.ok,
        errorMessage: parsed.data.errorMessage,
      })

      return reply.status(201).ok(created)
    },
  )

  app.get<{ Params: { id: string; database: string } }>(
    '/api/v1/connections/:id/databases/:database/metadata',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const { adapter, record } = connectionService.getConnectedAdapter(
        config,
        request.params.id,
      )
      const database = request.params.database
      const tables = await adapter.listTables(request.params.id, database)

      const tableNames = tables
        .filter((entry) => entry.type === 'table')
        .map((entry) => entry.name)
      const viewNames = tables
        .filter((entry) => entry.type === 'view')
        .map((entry) => entry.name)

      return reply.ok({
        connectionId: record.id,
        connectionName: record.name,
        engine: record.engine,
        database,
        tableCount: tableNames.length,
        viewCount: viewNames.length,
        tables: tableNames,
        views: viewNames,
        generatedAt: new Date().toISOString(),
      })
    },
  )

  app.get<{
    Params: { id: string; table: string }
    Querystring: { database?: string }
  }>(
    '/api/v1/connections/:id/tables/:table/columns',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const { adapter } = connectionService.getConnectedAdapter(
        config,
        request.params.id,
      )
      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        request.query?.database,
      )

      const columns = buildColumnEntries(metadata.columns, metadata.indexes)
      return reply.ok(
        {
          connectionId: metadata.connectionId,
          database: metadata.database,
          tableName: metadata.tableName,
          columnCount: columns.length,
          primaryKey: columns
            .filter((column) => column.primaryKey)
            .map((column) => column.name),
          columns,
        },
        { total: columns.length },
      )
    },
  )

  app.get<{
    Params: { id: string; table: string }
    Querystring: Record<string, string | undefined>
  }>(
    '/api/v1/connections/:id/tables/:table/rows',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = tableRowsQuerySchema.safeParse(request.query ?? {})
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Parameter baris tabel tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const { adapter, record } = connectionService.getConnectedAdapter(
        config,
        request.params.id,
      )
      const engine = assertSqlEngine(record.engine)
      const { page, pageSize, sortBy, sortDir, search, database } = parsed.data

      const metadata = await adapter.getTableMetadata(
        request.params.id,
        request.params.table,
        database,
      )
      const columnNames = metadata.columns.map((column) => column.name)

      if (sortBy && !columnNames.includes(sortBy)) {
        throw AppError.badRequest(
          `Kolom "${sortBy}" tidak ada pada tabel ${metadata.tableName}.`,
        )
      }

      const conditions: string[] = []
      const trimmedSearch = search?.trim()
      if (trimmedSearch) {
        const backslash = usesBackslashEscapes(engine)
        const pattern = sqlStringLiteral(`%${trimmedSearch}%`, {
          escapeBackslash: backslash,
        })
        const searchable = metadata.columns.filter(
          (column) =>
            TEXT_TYPE_PATTERN.test(column.dataType) ||
            column.dataType.trim().length === 0,
        )
        if (searchable.length === 0) {
          throw AppError.badRequest(
            'Tabel ini tidak memiliki kolom teks untuk pencarian.',
          )
        }
        conditions.push(
          `(${searchable
            .map((column) => `${quoteIdentifier(engine, column.name)} LIKE ${pattern}`)
            .join(' OR ')})`,
        )
      }

      const sql = [
        `SELECT * FROM ${quoteQualifiedTable(engine, metadata.tableName, database)}`,
        conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
        sortBy
          ? `ORDER BY ${quoteIdentifier(engine, sortBy)} ${sortDir.toUpperCase()}`
          : '',
        buildLimitOffset(page, pageSize),
      ]
        .filter((part) => part.length > 0)
        .join(' ')

      const result = await adapter.executeQuery(request.params.id, sql, {
        database,
        limit: pageSize,
      })

      return reply.ok(
        {
          connectionId: metadata.connectionId,
          database: metadata.database,
          tableName: metadata.tableName,
          page,
          pageSize,
          totalRows: metadata.rowCount,
          returnedRows: result.rows.length,
          columns: result.columns,
          rows: result.rows,
          durationMs: result.durationMs,
          sql,
        },
        { total: metadata.rowCount, page, pageSize },
      )
    },
  )
}
