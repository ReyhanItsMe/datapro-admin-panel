import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { collationService } from '../services/collationService.js'
import { connectionService } from '../services/connectionService.js'
import { queryHistoryService } from '../services/queryHistoryService.js'

const engineEnum = z.enum([
  'postgresql',
  'mysql',
  'mariadb',
  'sqlite',
  'mongodb',
  'redis',
])

const groupEnum = z.enum(['Local', 'Development', 'Production'])

const createConnectionSchema = z.object({
  name: z.string().trim().min(2).max(60),
  engine: engineEnum,
  group: groupEnum.default('Local'),
  host: z.string().trim().optional(),
  port: z.coerce.number().int().min(0).max(65535).optional(),
  database: z.string().trim().min(1),
  username: z.string().trim().optional(),
  password: z.string().optional(),
  filePath: z.string().trim().optional(),
  ssl: z.boolean().optional().default(false),
})

const updateConnectionSchema = createConnectionSchema.partial()

const queryBodySchema = z.object({
  query: z.string().trim().min(1, 'Query SQL wajib diisi'),
  database: z.string().trim().optional(),
  limit: z.number().int().min(1).max(5000).optional(),
})

export function registerConnectionRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/connections', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    return {
      success: true,
      data: connectionService.list(config),
    }
  })

  app.post(
    '/api/v1/connections',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = createConnectionSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Input koneksi tidak valid.',
        })
      }

      if (
        parsed.data.engine === 'sqlite' &&
        (!parsed.data.filePath || parsed.data.filePath.trim().length === 0)
      ) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Path file SQLite wajib diisi.',
        })
      }

      const config = getConfig()
      const created = connectionService.create(config, parsed.data)
      return reply.status(201).send({
        success: true,
        data: created,
      })
    },
  )

  app.put<{ Params: { id: string } }>(
    '/api/v1/connections/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = updateConnectionSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Input pembaruan tidak valid.',
        })
      }

      const config = getConfig()
      const updated = connectionService.update(
        config,
        request.params.id,
        parsed.data,
      )
      if (!updated) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Profil koneksi tidak ditemukan.',
        })
      }

      return {
        success: true,
        data: updated,
      }
    },
  )

  app.delete<{ Params: { id: string } }>(
    '/api/v1/connections/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const deleted = await connectionService.remove(config, request.params.id)
      if (!deleted) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Profil koneksi tidak ditemukan.',
        })
      }

      return {
        success: true,
        data: { deleted: true },
      }
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/test',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const result = await connectionService.testConnection(
          config,
          request.params.id,
        )
        return {
          success: true,
          data: result,
        }
      } catch (error) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message:
            error instanceof Error
              ? error.message
              : 'Profil koneksi tidak ditemukan.',
        })
      }
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/connect',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const profile = await connectionService.connect(
          config,
          request.params.id,
        )
        return {
          success: true,
          data: profile,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'CONNECT_FAILED',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menghubungkan ke database.',
        })
      }
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/disconnect',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const profile = await connectionService.disconnect(
          config,
          request.params.id,
        )
        return {
          success: true,
          data: profile,
        }
      } catch (error) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message:
            error instanceof Error
              ? error.message
              : 'Profil koneksi tidak ditemukan.',
        })
      }
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/connections/:id/databases',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const { adapter } = connectionService.getConnectedAdapter(
          config,
          request.params.id,
        )
        const databases = await adapter.listDatabases(request.params.id)
        return {
          success: true,
          data: databases,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'ADAPTER_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal membaca daftar database.',
        })
      }
    },
  )

  app.get<{ Params: { id: string }; Querystring: { database?: string } }>(
    '/api/v1/connections/:id/tables',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const { adapter } = connectionService.getConnectedAdapter(
          config,
          request.params.id,
        )
        const tables = await adapter.listTables(
          request.params.id,
          request.query.database,
        )
        return {
          success: true,
          data: tables,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'ADAPTER_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal membaca daftar tabel.',
        })
      }
    },
  )

  app.get<{
    Params: { id: string; table: string }
    Querystring: { database?: string }
  }>(
    '/api/v1/connections/:id/tables/:table',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const { adapter } = connectionService.getConnectedAdapter(
          config,
          request.params.id,
        )
        const metadata = await adapter.getTableMetadata(
          request.params.id,
          request.params.table,
          request.query.database,
        )
        return {
          success: true,
          data: metadata,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'ADAPTER_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal membaca metadata tabel.',
        })
      }
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/query',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = queryBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Query tidak valid.',
        })
      }

      const config = getConfig()
      try {
        const { record, adapter } = connectionService.getConnectedAdapter(
          config,
          request.params.id,
        )
        const result = await adapter.executeQuery(
          request.params.id,
          parsed.data.query,
          {
            database: parsed.data.database,
            limit: parsed.data.limit,
          },
        )
        queryHistoryService.record(config, {
          connectionId: record.id,
          connectionName: record.name,
          engine: record.engine,
          database: parsed.data.database ?? record.database,
          sqlText: parsed.data.query,
          durationMs: result.durationMs,
          rowCount: result.rowCount,
          ok: true,
        })
        return {
          success: true,
          data: result,
        }
      } catch (error) {
        const profile = connectionService
          .list(config)
          .find((c) => c.id === request.params.id)
        if (profile) {
          queryHistoryService.record(config, {
            connectionId: profile.id,
            connectionName: profile.name,
            engine: profile.engine,
            database: parsed.data.database ?? profile.database,
            sqlText: parsed.data.query,
            durationMs: 0,
            rowCount: 0,
            ok: false,
            errorMessage:
              error instanceof Error
                ? error.message
                : 'Gagal mengeksekusi query.',
          })
        }
        return reply.status(400).send({
          success: false,
          code: 'QUERY_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal mengeksekusi query.',
        })
      }
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/connections/:id/collations',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const info = await collationService.inspect(config, request.params.id)
        return {
          success: true,
          data: info,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'COLLATION_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal memuat info penyortiran & karakter server.',
        })
      }
    },
  )

  app.put<{ Params: { id: string } }>(
    '/api/v1/connections/:id/collation',
    { preHandler: requireAuth },
    async (request, reply) => {
      const bodySchema = z.object({
        collation: z.string().trim().min(1).max(80),
      })
      const parsed = bodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Nama kolasi wajib diisi.',
        })
      }

      const config = getConfig()
      try {
        const updated = await collationService.updateCollation(
          config,
          request.params.id,
          parsed.data.collation,
        )
        return {
          success: true,
          data: updated,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'COLLATION_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal memperbarui kolasi server.',
        })
      }
    },
  )
}
