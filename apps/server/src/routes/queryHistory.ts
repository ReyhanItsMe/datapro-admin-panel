import type { FastifyInstance } from 'fastify'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { queryHistoryService } from '../services/queryHistoryService.js'

export function registerQueryHistoryRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/query-history', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    return {
      success: true,
      data: queryHistoryService.list(config),
    }
  })

  app.delete('/api/v1/query-history', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    queryHistoryService.clear(config)
    return {
      success: true,
      data: { cleared: true },
    }
  })
}
