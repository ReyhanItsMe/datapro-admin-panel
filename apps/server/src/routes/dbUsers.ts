import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { dbUserService } from '../services/dbUserService.js'

const createUserSchema = z.object({
  connectionId: z.string().trim().min(1),
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1),
  host: z.string().trim().optional(),
  database: z.string().trim().optional(),
  role: z.enum(['read', 'readWrite', 'admin']).optional().default('readWrite'),
})

const deleteUserSchema = z.object({
  connectionId: z.string().trim().min(1),
  username: z.string().trim().min(1),
  host: z.string().trim().optional(),
  database: z.string().trim().optional(),
})

const updatePrivilegesSchema = z.object({
  connectionId: z.string().trim().min(1),
  username: z.string().trim().min(1).max(64),
  host: z.string().trim().optional(),
  database: z.string().trim().optional(),
  role: z.enum(['read', 'readWrite', 'admin']),
})

export function registerDbUserRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get<{
    Querystring: { connectionId?: string; database?: string }
  }>('/api/v1/db-users', { preHandler: requireAuth }, async (request, reply) => {
    const connectionId = request.query.connectionId?.trim()
    if (!connectionId) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Query parameter connectionId wajib diisi.',
      })
    }

    const config = getConfig()
    try {
      const result = await dbUserService.listUsers(
        config,
        connectionId,
        request.query.database,
      )
      return {
        success: true,
        data: result,
      }
    } catch (error) {
      return reply.status(400).send({
        success: false,
        code: 'DB_USERS_ERROR',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal memuat daftar user database.',
      })
    }
  })

  app.post('/api/v1/db-users', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createUserSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Input user tidak valid.',
      })
    }

    const config = getConfig()
    try {
      await dbUserService.createUser(config, parsed.data)
      return reply.status(201).send({
        success: true,
        data: { created: true },
      })
    } catch (error) {
      return reply.status(400).send({
        success: false,
        code: 'DB_USER_CREATE_FAILED',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal membuat user database.',
      })
    }
  })

  app.delete('/api/v1/db-users', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = deleteUserSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Input hapus user tidak valid.',
      })
    }

    const config = getConfig()
    try {
      await dbUserService.deleteUser(config, parsed.data)
      return {
        success: true,
        data: { deleted: true },
      }
    } catch (error) {
      return reply.status(400).send({
        success: false,
        code: 'DB_USER_DELETE_FAILED',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal menghapus user database.',
      })
    }
  })

  app.patch(
    '/api/v1/db-users/privileges',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = updatePrivilegesSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Input hak akses tidak valid.',
        })
      }

      const config = getConfig()
      try {
        await dbUserService.updatePrivileges(config, parsed.data)
        return {
          success: true,
          data: { updated: true },
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'DB_USER_PRIVILEGES_FAILED',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal memperbarui hak akses user.',
        })
      }
    },
  )
}
