import {
  createCsrfToken,
  verifyCsrfToken,
  verifySessionToken,
  type SessionPayload,
} from '@datapro/security'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { RuntimeConfig } from '../config/authConfig.js'

export const SESSION_COOKIE_NAME = 'datapro_session'
export const CSRF_COOKIE_NAME = 'datapro_csrf'

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export interface AuthenticatedContext {
  username: string
  sessionId: string
  csrfToken: string
  payload: SessionPayload
}

export function getAuthenticatedContext(
  request: FastifyRequest,
  config: RuntimeConfig,
): AuthenticatedContext | null {
  const sessionCookie = request.cookies?.[SESSION_COOKIE_NAME]
  const payload = verifySessionToken(sessionCookie, config.auth.blowfishSecret)
  if (!payload) return null
  if (payload.sub !== config.auth.username) return null

  return {
    username: payload.sub,
    sessionId: payload.jti,
    csrfToken: createCsrfToken(payload.jti, config.auth.blowfishSecret),
    payload,
  }
}

export function createAuthPreHandler(getConfig: () => RuntimeConfig) {
  return async function requireAuthPreHandler(
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const config = getConfig()
    // `request.authContext` diisi `decorators/requestAuthDecorator.ts`;
    // fallback menjaga kompatibilitas bila dekorator belum terpasang.
    const authCtx = request.authContext ?? getAuthenticatedContext(request, config)
    if (!authCtx) {
      return reply.status(401).send({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Sesi belum aktif atau sudah berakhir. Silakan login.',
      })
    }

    if (MUTATING_METHODS.has(request.method.toUpperCase())) {
      const headerValue = request.headers['x-csrf-token']
      const headerToken = Array.isArray(headerValue)
        ? headerValue[0]
        : headerValue
      const cookieToken = request.cookies?.[CSRF_COOKIE_NAME]

      if (
        !verifyCsrfToken(
          headerToken,
          cookieToken,
          authCtx.sessionId,
          config.auth.blowfishSecret,
        )
      ) {
        return reply.status(403).send({
          success: false,
          code: 'CSRF_INVALID',
          message: 'Token CSRF tidak valid atau tidak cocok.',
        })
      }
    }
  }
}
