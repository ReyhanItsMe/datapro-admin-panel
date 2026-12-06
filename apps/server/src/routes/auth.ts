import {
  LoginRateLimiter,
  createCsrfToken,
  createSessionToken,
  isEncryptedPasswordFormat,
  verifyCsrfToken,
  verifyHashedPassword,
  verifyPlainPassword,
} from '@datapro/security'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  getAuthenticatedContext,
} from '../hooks/authGuard.js'
import { readPersistedSettings } from '../services/settingsService.js'

const loginBodySchema = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi').max(64),
  password: z.string().max(512).optional().default(''),
})

function buildDisplayName(username: string, config: RuntimeConfig): string {
  const settings = readPersistedSettings(config)
  if (settings.displayName.trim().length > 0) {
    return settings.displayName.trim()
  }
  if (username === 'root' || username === 'admin') {
    return `Local Admin (${username})`
  }
  return username
}

function buildAuthPolicy(config: RuntimeConfig) {
  return {
    allowNoPassword: config.auth.allowNoPassword,
    defaultUsername: config.auth.username,
    encryptedPassword: config.auth.encryptedPassword,
    blowfishConfigured: config.auth.blowfishSecret.length >= 64,
  }
}

export function registerAuthRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const rateLimiter = new LoginRateLimiter(10, 5 * 60 * 1000)

  app.get('/api/v1/auth/me', async (request) => {
    const config = getConfig()
    // Sesi sudah diresolusi sekali oleh `requestAuthDecorator`.
    const authCtx = request.authContext ?? getAuthenticatedContext(request, config)
    const authPolicy = buildAuthPolicy(config)

    if (!authCtx) {
      return {
        success: true,
        data: {
          authenticated: false,
          username: '',
          displayName: '',
          role: 'Single-User Admin',
          authPolicy,
        },
      }
    }

    return {
      success: true,
      data: {
        authenticated: true,
        username: authCtx.username,
        displayName: buildDisplayName(authCtx.username, config),
        role: 'Single-User Admin',
        csrfToken: authCtx.csrfToken,
        authPolicy,
      },
    }
  })

  app.post('/api/v1/auth/login', async (request, reply) => {
    const config = getConfig()
    const clientIp = request.ip || '127.0.0.1'

    const rateCheck = rateLimiter.check(clientIp)
    if (!rateCheck.allowed) {
      return reply.status(429).send({
        success: false,
        code: 'RATE_LIMITED',
        message: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${rateCheck.retryAfterSeconds} detik.`,
        details: { retryAfterSeconds: rateCheck.retryAfterSeconds },
      })
    }

    const parsed = loginBodySchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Input login tidak valid.',
      })
    }

    const { username, password } = parsed.data

    // Mode tanpa password hanya sah bila memang belum ada password tersimpan.
    // Tanpa penjagaan ini, konfigurasi dengan password + allowNoPassword=true
    // masih bisa dimasuki dengan password kosong.
    const noPasswordMode = config.auth.allowNoPassword && config.auth.password.length === 0

    if (!noPasswordMode && password.length === 0) {
      return reply.status(400).send({
        success: false,
        code: 'PASSWORD_REQUIRED',
        message:
          'Password wajib diisi karena mode without password dinonaktifkan.',
      })
    }

    if (username !== config.auth.username) {
      rateLimiter.recordFailure(clientIp)
      return reply.status(401).send({
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Username atau password tidak sesuai dengan konfigurasi.',
      })
    }

    let passwordMatches: boolean

    if (noPasswordMode) {
      passwordMatches = true
    } else if (config.auth.encryptedPassword) {
      if (!isEncryptedPasswordFormat(config.auth.password)) {
        return reply.status(500).send({
          success: false,
          code: 'AUTH_CONFIG_INVALID',
          message:
            'Mode encryptedPassword aktif, namun password di datapro.config.json belum berbentuk hash terenkripsi. Jalankan: npm run generate:password',
        })
      }
      passwordMatches = verifyHashedPassword(password, config.auth.password)
    } else {
      if (config.auth.password.length === 0 && password.length > 0) {
        passwordMatches = false
      } else {
        passwordMatches = verifyPlainPassword(password, config.auth.password)
      }
    }

    if (!passwordMatches) {
      const failState = rateLimiter.recordFailure(clientIp)
      return reply.status(401).send({
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Username atau password salah.',
        details: { remainingAttempts: failState.remaining },
      })
    }

    rateLimiter.reset(clientIp)

    const { token: sessionToken, payload } = createSessionToken(
      config.auth.username,
      config.auth.blowfishSecret,
      config.auth.sessionTtlSeconds,
    )
    const csrfToken = createCsrfToken(payload.jti, config.auth.blowfishSecret)

    const cookieBase = {
      path: '/',
      sameSite: 'lax' as const,
      maxAge: config.auth.sessionTtlSeconds,
      secure: request.protocol === 'https',
    }

    reply.setCookie(SESSION_COOKIE_NAME, sessionToken, {
      ...cookieBase,
      httpOnly: true,
    })
    reply.setCookie(CSRF_COOKIE_NAME, csrfToken, {
      ...cookieBase,
      httpOnly: false,
    })

    return {
      success: true,
      data: {
        authenticated: true,
        username: config.auth.username,
        displayName: buildDisplayName(config.auth.username, config),
        role: 'Single-User Admin',
        csrfToken,
        authPolicy: buildAuthPolicy(config),
      },
    }
  })

  app.post('/api/v1/auth/logout', async (request, reply) => {
    const config = getConfig()
    const authCtx = getAuthenticatedContext(request, config)

    if (authCtx) {
      const headerValue = request.headers['x-csrf-token']
      const headerToken = Array.isArray(headerValue)
        ? headerValue[0]
        : headerValue
      const cookieToken = request.cookies?.[CSRF_COOKIE_NAME]
      if (
        headerToken &&
        cookieToken &&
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
          message: 'Token CSRF tidak valid.',
        })
      }
    }

    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' })
    reply.clearCookie(CSRF_COOKIE_NAME, { path: '/' })

    return {
      success: true,
      data: { ok: true },
    }
  })
}
