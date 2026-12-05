import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import {
  buildSettingsResponse,
  readPersistedSettings,
  writePersistedSettings,
} from '../services/settingsService.js'

const updateSettingsBodySchema = z.object({
  displayName: z.string().trim().max(64).optional(),
  workspaceTitle: z.string().trim().max(80).optional(),
  theme: z.enum(['system', 'dark', 'light']).optional(),
  queryTimeoutMs: z.number().int().min(5000).max(300_000).optional(),
  maxResultRows: z.number().int().min(50).max(10_000).optional(),
  defaultPageSize: z.number().int().min(10).max(500).optional(),
  confirmDestructiveSql: z.boolean().optional(),
  showExecutionMetrics: z.boolean().optional(),
  compactMode: z.boolean().optional(),
})

export function registerSettingsRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/settings', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    const settings = readPersistedSettings(config)
    return {
      success: true,
      data: buildSettingsResponse(config, settings),
    }
  })

  app.put(
    '/api/v1/settings',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = updateSettingsBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Format pengaturan tidak valid.',
        })
      }

      const config = getConfig()
      const saved = writePersistedSettings(config, parsed.data)
      return {
        success: true,
        data: buildSettingsResponse(config, saved),
      }
    },
  )
}
