import { isValidBlowfishSecret } from '@datapro/security'
import fastifyCookie from '@fastify/cookie'
import fastifyWebsocket from '@fastify/websocket'
import Fastify from 'fastify'
import {
  loadRuntimeConfig,
  type RuntimeConfig,
} from '../config/authConfig.js'
import {
  registerPrdCompatibilityController,
  registerSavedQueryController,
  registerSchemaDiffController,
  registerTableEditorController,
} from '../controllers/index.js'
import {
  registerReplyEnvelopeDecorator,
  registerRequestAuthDecorator,
} from '../decorators/index.js'
import { buildErrorBody, normalizeError } from '../errors/errorNormalizer.js'
import {
  assertRemoteAccessPolicy,
  registerApiRateLimiter,
  registerSecurityHeaders,
} from '../middleware/index.js'
import { registerAuthRoutes } from '../routes/auth.js'
import { registerBackupRoutes } from '../routes/backup.js'
import { registerConnectionRoutes } from '../routes/connections.js'
import { registerDbUserRoutes } from '../routes/dbUsers.js'
import { registerFilesystemRoutes } from '../routes/filesystem.js'
import { registerImportExportRoutes } from '../routes/importExport.js'
import { registerMonitoringRoutes } from '../routes/monitoring.js'
import { registerPluginRoutes } from '../routes/plugins.js'
import { registerQueryHistoryRoutes } from '../routes/queryHistory.js'
import { registerSettingsRoutes } from '../routes/settings.js'
import { registerSystemRoutes } from '../routes/system.js'
import { backupService } from '../services/backupService.js'
import { createLoggerRedactOptions } from '../utils/secretRedactor.js'
import { registerMonitoringWebsocket } from '../websocket/monitoringWs.js'

export interface CreateServerOptions {
  getConfig?: () => RuntimeConfig
  /** Override batas rate limiter (dipakai pengujian). */
  rateLimit?: {
    enabled?: boolean
    windowMs?: number
    defaultMax?: number
    heavyMax?: number
  }
  /** Nonaktifkan hook header keamanan (dipakai pengujian). */
  securityHeaders?: boolean
}

export function createServer(options: CreateServerOptions = {}) {
  const getConfig = options.getConfig ?? (() => loadRuntimeConfig())

  // Validasi konfigurasi awal saat startup (termasuk blowfishSecret minimal 64 karakter)
  const initialConfig = getConfig()
  if (!isValidBlowfishSecret(initialConfig.auth.blowfishSecret)) {
    throw new Error(
      'auth.blowfishSecret wajib minimal 64 karakter (mirip blowfish_secret). Jalankan "npm run generate:secret".',
    )
  }

  // Kebijakan remote access (PRD §7): gagal cepat sebelum server menerima trafik.
  const remoteAccess = assertRemoteAccessPolicy(initialConfig)

  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      redact: createLoggerRedactOptions(),
    },
  })

  app.register(fastifyCookie)
  app.register(fastifyWebsocket)

  const rateLimit = options.rateLimit ?? {}
  registerApiRateLimiter(app, {
    enabled: rateLimit.enabled,
    windowMs: rateLimit.windowMs,
    defaultMax: rateLimit.defaultMax,
    heavyMax: rateLimit.heavyMax,
  })
  registerSecurityHeaders(app, { enabled: options.securityHeaders })

  for (const finding of remoteAccess.findings) {
    if (finding.severity === 'error') {
      app.log.warn({ code: finding.code }, finding.message)
    } else {
      app.log.info({ code: finding.code }, finding.message)
    }
  }

  app.setErrorHandler((error, request, reply) => {
    const normalized = normalizeError(error)
    const requestId = request.id
    if (normalized.statusCode >= 500) {
      request.log.error({ err: error, code: normalized.code }, 'Permintaan gagal diproses.')
    } else {
      request.log.warn({ code: normalized.code, msg: normalized.message })
    }
    return reply
      .status(normalized.statusCode)
      .send(buildErrorBody(normalized, requestId))
  })

  app.register(async (instance) => {
    // Dekorator harus terdaftar sebelum route agar tersedia di seluruh handler.
    registerRequestAuthDecorator(instance, getConfig)
    registerReplyEnvelopeDecorator(instance)

    registerSystemRoutes(instance, getConfig)
    registerAuthRoutes(instance, getConfig)
    registerSettingsRoutes(instance, getConfig)
    registerConnectionRoutes(instance, getConfig)
    registerFilesystemRoutes(instance, getConfig)
    registerBackupRoutes(instance, getConfig)
    registerImportExportRoutes(instance, getConfig)
    registerMonitoringRoutes(instance, getConfig)
    registerMonitoringWebsocket(instance, getConfig)
    registerDbUserRoutes(instance, getConfig)
    registerPluginRoutes(instance, getConfig)
    registerQueryHistoryRoutes(instance, getConfig)
    registerPrdCompatibilityController(instance, getConfig)
    registerSavedQueryController(instance, getConfig)
    registerSchemaDiffController(instance, getConfig)
    registerTableEditorController(instance, getConfig)
  })

  const schedulerTimer = setInterval(() => {
    void backupService.runDueSchedules(getConfig())
  }, 60_000)
  schedulerTimer.unref()

  app.addHook('onClose', async () => {
    clearInterval(schedulerTimer)
  })

  return app
}
