import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { pluginService } from '../services/pluginService.js'

const togglePluginSchema = z.object({
  enabled: z.boolean(),
})

const createPluginSchema = z.object({
  id: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(80),
  version: z.string().trim().min(1).max(24).default('1.0.0'),
  description: z.string().trim().min(2).max(240),
  permissions: z.array(z.string().trim()).default([]),
})

export function registerPluginRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/plugins', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    return {
      success: true,
      data: pluginService.list(config),
    }
  })

  app.patch<{ Params: { id: string } }>(
    '/api/v1/plugins/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = togglePluginSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Field enabled (boolean) wajib diisi.',
        })
      }

      const config = getConfig()
      const updated = pluginService.toggle(
        config,
        request.params.id,
        parsed.data.enabled,
      )
      if (!updated) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Plugin tidak ditemukan.',
        })
      }

      return {
        success: true,
        data: updated,
      }
    },
  )

  app.post('/api/v1/plugins', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createPluginSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Manifest plugin tidak valid.',
      })
    }

    const config = getConfig()
    try {
      const created = pluginService.register(config, parsed.data)
      return reply.status(201).send({
        success: true,
        data: created,
      })
    } catch (error) {
      return reply.status(400).send({
        success: false,
        code: 'PLUGIN_ERROR',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal mendaftarkan plugin.',
      })
    }
  })

  app.delete<{ Params: { id: string } }>(
    '/api/v1/plugins/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const deleted = pluginService.remove(config, request.params.id)
        if (!deleted) {
          return reply.status(404).send({
            success: false,
            code: 'NOT_FOUND',
            message: 'Plugin tidak ditemukan.',
          })
        }
        return {
          success: true,
          data: { deleted: true },
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menghapus plugin.',
        })
      }
    },
  )
}
