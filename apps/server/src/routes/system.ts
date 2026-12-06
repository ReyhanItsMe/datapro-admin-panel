import type { FastifyInstance } from 'fastify'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { APP_VERSION } from '../version.js'

export async function registerSystemRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/system/health', async () => {
    return {
      success: true,
      data: {
        status: 'ok' as const,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    }
  })

  app.get(
    '/api/v1/system/info',
    { preHandler: requireAuth },
    async () => {
      const config = getConfig()
      return {
        success: true,
        data: {
          name: 'DataPro Admin Panel',
          version: APP_VERSION,
          environment: process.env.NODE_ENV ?? 'development',
          host: config.server.host,
          port: config.server.port,
          supportedEngines: [
            'postgresql',
            'mysql',
            'mariadb',
            'sqlite',
            'mongodb',
            'redis',
          ],
        },
      }
    },
  )
}
