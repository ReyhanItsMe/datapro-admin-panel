import type { FastifyInstance } from 'fastify'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { monitoringService } from '../services/monitoringService.js'

export function registerMonitoringRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/monitoring', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    const snapshot = await monitoringService.getSnapshot(config)
    return {
      success: true,
      data: snapshot,
    }
  })

  app.get<{ Querystring: { intervalMs?: string } }>(
    '/api/v1/monitoring/stream',
    { preHandler: requireAuth },
    async (request, reply) => {
      const requested = Number(request.query.intervalMs)
      const intervalMs = Number.isFinite(requested)
        ? Math.min(10_000, Math.max(1_000, Math.round(requested)))
        : 1_500

      reply.hijack()
      const res = reply.raw
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })

      let closed = false
      let inFlight = false

      const pushSample = async () => {
        if (closed || inFlight) return
        inFlight = true
        try {
          const snapshot = await monitoringService.getSnapshot(getConfig())
          if (!closed) {
            res.write(`event: snapshot\n`)
            res.write(`data: ${JSON.stringify(snapshot)}\n\n`)
          }
        } catch {
          // ignore transient read errors while streaming
        } finally {
          inFlight = false
        }
      }

      void pushSample()

      const timer = setInterval(() => {
        void pushSample()
      }, intervalMs)

      const heartbeat = setInterval(() => {
        if (!closed) {
          res.write(': heartbeat\n\n')
        }
      }, 15_000)

      request.raw.on('close', () => {
        closed = true
        clearInterval(timer)
        clearInterval(heartbeat)
      })
    },
  )

  app.delete('/api/v1/monitoring/logs', { preHandler: requireAuth }, async () => {
    monitoringService.clearLogs()
    return {
      success: true,
      data: { cleared: true },
    }
  })
}
