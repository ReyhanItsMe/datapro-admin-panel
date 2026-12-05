import type { FastifyInstance } from 'fastify'

export async function registerSystemRoutes(app: FastifyInstance) {
  app.get('/api/v1/system/health', async () => {
    return {
      status: 'ok',
      service: 'datapro-server',
      version: '0.7.0',
      timestamp: new Date().toISOString(),
    }
  })
}
