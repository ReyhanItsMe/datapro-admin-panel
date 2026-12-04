import Fastify from 'fastify'
import { registerSystemRoutes } from '../routes/system.js'

export function createServer() {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
  })

  app.register(registerSystemRoutes)

  return app
}
