import type { FastifyInstance } from 'fastify'
import type { RuntimeConfig } from '../config/authConfig.js'
import { getAuthenticatedContext } from '../hooks/authGuard.js'
import { monitoringService } from '../services/monitoringService.js'

export function registerMonitoringWebsocket(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  app.get<{ Querystring: { intervalMs?: string } }>(
    '/ws/monitoring',
    { websocket: true },
    (socket, request) => {
      const config = getConfig()
      const session = getAuthenticatedContext(request, config)
      if (!session) {
        socket.close(4401, 'Unauthorized')
        return
      }

      let intervalMs = Math.min(
        10_000,
        Math.max(500, Number(request.query.intervalMs ?? 1500) || 1500),
      )
      let closed = false
      let inFlight = false

      const sendSnapshot = async () => {
        if (closed || inFlight || socket.readyState !== 1) return
        inFlight = true
        try {
          const payload = await monitoringService.getSnapshot(getConfig())
          if (!closed && socket.readyState === 1) {
            socket.send(JSON.stringify({ type: 'snapshot', data: payload }))
          }
        } catch {
          // ignore transient sampling errors
        } finally {
          inFlight = false
        }
      }

      void sendSnapshot()
      let timer = setInterval(() => {
        void sendSnapshot()
      }, intervalMs)

      socket.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
        try {
          const msg = JSON.parse(String(raw)) as {
            type?: string
            intervalMs?: number
          }
          if (msg.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', ts: Date.now() }))
          } else if (
            msg.type === 'setInterval' &&
            typeof msg.intervalMs === 'number'
          ) {
            intervalMs = Math.min(10_000, Math.max(500, msg.intervalMs))
            clearInterval(timer)
            timer = setInterval(() => {
              void sendSnapshot()
            }, intervalMs)
          }
        } catch {
          // Ignore malformed client frame
        }
      })

      socket.on('close', () => {
        closed = true
        clearInterval(timer)
      })
    },
  )
}
