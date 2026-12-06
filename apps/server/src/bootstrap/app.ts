import { LifecycleManager } from '@datapro/core'
import path from 'node:path'
import { isValidBlowfishSecret } from '@datapro/security'
import fastifyCookie from '@fastify/cookie'
import fastifyWebsocket from '@fastify/websocket'
import Fastify, {
  LogController,
  type FastifyBaseLogger,
  type FastifyServerOptions,
} from 'fastify'
import {
  loadRuntimeConfig,
  type RuntimeConfig,
} from '../config/authConfig.js'
import { registerStaticWeb, resolveWebDistDir } from './staticWeb.js'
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
import { connectionService } from '../services/connectionService.js'
import { queryCancellationService } from '../services/queryCancellationService.js'
import { sshTunnelService } from '../services/sshTunnelService.js'
import { createLogger, describeRequest } from '../logging/index.js'
import { registerMonitoringWebsocket } from '../websocket/monitoringWs.js'

/**
 * Controller log bawaan Fastify mencetak **dua** baris per request
 * ("incoming request" + "request completed") lengkap dengan dump objek `req`/`res`.
 * Kelas ini membungkam keduanya; satu baris akses rapi dibuat di hook `onResponse`
 * (lihat `describeRequest`), sehingga aset statis pun bisa diturunkan ke level debug.
 */
class SingleLineLogController extends LogController {
  override incomingRequest(): void {}

  override requestCompleted(): void {}

  override routeNotFound(): void {}
}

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

  // Opsi diberi tipe eksplisit agar overload `Fastify()` tetap memilih varian
  // HTTP biasa (bukan HTTP/2), seperti sebelum logger diganti.
  const serverOptions: FastifyServerOptions = {
    // Instance pino asli; di-cast agar tipe generic FastifyInstance tetap
    // `FastifyBaseLogger` seperti sebelumnya (dipakai seluruh route/hook).
    loggerInstance: createLogger() as unknown as FastifyBaseLogger,
    // Fastify memakai `u instanceof LogController`, jadi yang diberikan instance.
    logController: new SingleLineLogController(),
  }
  const app = Fastify(serverOptions)

  app.addHook('onResponse', (request, reply, done) => {
    const entry = describeRequest({
      method: request.method,
      url: request.url,
      status: reply.statusCode,
      durationMs: reply.elapsedTime,
    })
    request.log[entry.level]({ request: entry.fields })
    done()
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

  /**
   * Siklus hidup: scheduler backup hanya hidup di antara start dan stop, dan
   * saat server dimatikan semua sumber daya dilepas dengan urutan LIFO
   * (kueri aktif → koneksi database → tunnel SSH → scheduler).
   */
  const lifecycle = new LifecycleManager({
    log: (level, message) => app.log[level](message),
  })
  let schedulerTimer: ReturnType<typeof setInterval> | null = null

  lifecycle.onStart('backup-scheduler', () => {
    schedulerTimer = setInterval(() => {
      void backupService.runDueSchedules(getConfig())
    }, 60_000)
    schedulerTimer.unref()
  })

  lifecycle.onStop('backup-scheduler', () => {
    if (schedulerTimer) clearInterval(schedulerTimer)
    schedulerTimer = null
  })

  lifecycle.onStop('ssh-tunnels', async () => {
    const closed = await sshTunnelService.closeAll()
    if (closed > 0) app.log.info(`lifecycle stop: ${closed} tunnel SSH ditutup.`)
  })

  lifecycle.onStop('database-connections', async () => {
    const closed = await connectionService.disconnectAll(getConfig())
    if (closed > 0) {
      app.log.info(`lifecycle stop: ${closed} koneksi database diputus.`)
    }
  })

  // Didaftarkan **setelah** koneksi karena stop berjalan LIFO: kueri aktif
  // harus dibatalkan selagi handle koneksinya masih hidup.
  lifecycle.onStop('active-queries', () => {
    const cancelled = queryCancellationService.engine.clear()
    if (cancelled > 0) {
      app.log.warn(`lifecycle stop: ${cancelled} kueri aktif dibatalkan.`)
    }
  })

  // Sajikan UI hasil build bila ada (satu port untuk UI + API).
  const repoRoot = path.resolve(import.meta.dirname, '../../../..')
  const staticWeb = registerStaticWeb(app, { distDir: resolveWebDistDir(repoRoot) })
  if (staticWeb.enabled) {
    // Rinciannya tampil di banner startup; baris ini hanya untuk LOG_LEVEL=debug.
    app.log.debug(`UI web disajikan dari ${staticWeb.root}`)
  } else {
    app.log.warn('Hasil build web belum ada — server berjalan sebagai API saja. Jalankan: npm run build')
  }

  void lifecycle.start()

  app.addHook('onClose', async () => {
    const report = await lifecycle.stop()
    for (const failure of report.failures) {
      app.log.error(
        `lifecycle stop: "${failure.name}" gagal — ${failure.error.message}`,
      )
    }
  })

  return app
}
