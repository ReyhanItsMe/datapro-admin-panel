import fs from 'node:fs'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { connectionService } from '../services/connectionService.js'
import { queryCancellationService } from '../services/queryCancellationService.js'
import { queryHistoryService } from '../services/queryHistoryService.js'
import { resolveStorageDir } from '../services/settingsService.js'

export interface SavedQueryRecord {
  id: string
  name: string
  sqlText: string
  connectionId?: string
  database?: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

const savedQueriesFile = (config: RuntimeConfig): string =>
  path.join(resolveStorageDir(config), 'saved-queries.json')

export function listSavedQueries(config: RuntimeConfig): SavedQueryRecord[] {
  const filePath = savedQueriesFile(config)
  if (!fs.existsSync(filePath)) return []
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
    return Array.isArray(parsed) ? (parsed as SavedQueryRecord[]) : []
  } catch {
    return []
  }
}

function writeSavedQueries(
  config: RuntimeConfig,
  records: SavedQueryRecord[],
): void {
  const filePath = savedQueriesFile(config)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, `${JSON.stringify(records, null, 2)}\n`, 'utf8')
}

const createSchema = z.object({
  name: z.string().trim().min(1, 'Nama query wajib diisi').max(120),
  sqlText: z.string().trim().min(1, 'Isi query wajib diisi').max(20_000),
  connectionId: z.string().trim().max(120).optional(),
  database: z.string().trim().max(120).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional().default([]),
})

const updateSchema = createSchema.partial()

const listQuerySchema = z.object({
  connectionId: z.string().trim().max(120).optional(),
  tag: z.string().trim().max(32).optional(),
  search: z.string().trim().max(200).optional(),
})

const runSchema = z.object({
  connectionId: z.string().trim().max(120).optional(),
  database: z.string().trim().max(120).optional(),
  limit: z.number().int().min(1).max(5000).optional(),
  timeoutMs: z.number().int().min(1000).max(300_000).optional(),
})

function generateId(): string {
  return `sq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/**
 * CRUD **Saved Queries** (`storage/saved-queries.json`) + eksekusi langsung.
 * Endpoint:
 * - `GET/POST /api/v1/saved-queries`
 * - `PATCH/DELETE /api/v1/saved-queries/:id`
 * - `POST /api/v1/saved-queries/:id/run`
 */
export function registerSavedQueryController(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
): void {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get<{ Querystring: Record<string, string | undefined> }>(
    '/api/v1/saved-queries',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = listQuerySchema.safeParse(request.query ?? {})
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest('Parameter daftar query tersimpan tidak valid.'),
        )
      }

      const config = getConfig()
      const { connectionId, tag, search } = parsed.data
      const needle = search?.toLowerCase()

      const data = listSavedQueries(config)
        .filter((record) =>
          connectionId
            ? record.connectionId === connectionId || !record.connectionId
            : true,
        )
        .filter((record) => (tag ? record.tags.includes(tag) : true))
        .filter((record) =>
          needle
            ? record.name.toLowerCase().includes(needle) ||
              record.sqlText.toLowerCase().includes(needle)
            : true,
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

      return reply.ok(data, { total: data.length })
    },
  )

  app.post('/api/v1/saved-queries', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.fail(
        AppError.badRequest(
          parsed.error.issues[0]?.message ?? 'Data query tersimpan tidak valid.',
        ),
      )
    }

    const config = getConfig()
    const now = new Date().toISOString()
    const created: SavedQueryRecord = {
      id: generateId(),
      name: parsed.data.name,
      sqlText: parsed.data.sqlText,
      connectionId: parsed.data.connectionId,
      database: parsed.data.database,
      tags: parsed.data.tags,
      createdAt: now,
      updatedAt: now,
    }

    writeSavedQueries(config, [created, ...listSavedQueries(config)])
    return reply.status(201).ok(created)
  })

  app.patch<{ Params: { id: string } }>(
    '/api/v1/saved-queries/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = updateSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Data pembaruan tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const records = listSavedQueries(config)
      const index = records.findIndex((record) => record.id === request.params.id)
      if (index < 0) throw AppError.notFound('Query tersimpan tidak ditemukan.')

      const current = records[index] as SavedQueryRecord
      const updated: SavedQueryRecord = {
        ...current,
        ...parsed.data,
        tags: parsed.data.tags ?? current.tags,
        updatedAt: new Date().toISOString(),
      }
      records[index] = updated
      writeSavedQueries(config, records)
      return reply.ok(updated)
    },
  )

  app.delete<{ Params: { id: string } }>(
    '/api/v1/saved-queries/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const records = listSavedQueries(config)
      const next = records.filter((record) => record.id !== request.params.id)
      if (next.length === records.length) {
        throw AppError.notFound('Query tersimpan tidak ditemukan.')
      }
      writeSavedQueries(config, next)
      return reply.ok({ deleted: true, id: request.params.id })
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/saved-queries/:id/run',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = runSchema.safeParse(request.body ?? {})
      if (!parsed.success) {
        return reply.fail(AppError.badRequest('Opsi eksekusi tidak valid.'))
      }

      const config = getConfig()
      const saved = listSavedQueries(config).find(
        (record) => record.id === request.params.id,
      )
      if (!saved) throw AppError.notFound('Query tersimpan tidak ditemukan.')

      const connectionId = parsed.data.connectionId ?? saved.connectionId
      if (!connectionId) {
        throw AppError.badRequest(
          'Query tersimpan belum dikaitkan ke koneksi. Pilih koneksi terlebih dahulu.',
        )
      }

      const { adapter, record } = connectionService.getConnectedAdapter(
        config,
        connectionId,
      )
      const database = parsed.data.database ?? saved.database
      const queryId = `sq-${saved.id}-${Date.now()}`

      try {
        const result = await queryCancellationService.runWithTimeoutAndCancel(
          queryId,
          connectionId,
          parsed.data.timeoutMs,
          () =>
            adapter.executeQuery(connectionId, saved.sqlText, {
              database,
              limit: parsed.data.limit,
            }),
        )

        queryHistoryService.record(config, {
          connectionId,
          connectionName: record.name,
          engine: record.engine,
          database,
          sqlText: saved.sqlText,
          durationMs: result.durationMs,
          rowCount: result.rowCount,
          ok: true,
        })

        return reply.ok({ savedQueryId: saved.id, ...result })
      } catch (error) {
        queryHistoryService.record(config, {
          connectionId,
          connectionName: record.name,
          engine: record.engine,
          database,
          sqlText: saved.sqlText,
          durationMs: 0,
          rowCount: 0,
          ok: false,
          errorMessage: error instanceof Error ? error.message : 'Query gagal.',
        })
        throw error
      }
    },
  )
}
