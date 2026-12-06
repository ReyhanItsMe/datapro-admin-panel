import type { FastifyInstance } from 'fastify'
import type { RuntimeConfig } from '../config/authConfig.js'
import { getAuthenticatedContext, type AuthenticatedContext } from '../hooks/authGuard.js'

declare module 'fastify' {
  interface FastifyRequest {
    /** Hasil resolusi sesi untuk request ini (`null` bila belum login). */
    authContext: AuthenticatedContext | null
  }
}

/**
 * Menyelesaikan sesi satu kali per request lalu menyimpannya di
 * `request.authContext` (bukan diulang di setiap route).
 *
 * PreHandler `createAuthPreHandler()` tetap menjadi gerbang otorisasi;
 * dekorator ini hanya menghilangkan duplikasi pembacaan cookie/CSRF.
 */
export function registerRequestAuthDecorator(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
): void {
  app.decorateRequest('authContext', null)

  app.addHook('onRequest', async (request) => {
    request.authContext = getAuthenticatedContext(request, getConfig())
  })
}
