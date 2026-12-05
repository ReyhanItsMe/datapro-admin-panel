import { isValidBlowfishSecret } from '@datapro/security'
import fastifyCookie from '@fastify/cookie'
import fastifyWebsocket from '@fastify/websocket'
import Fastify from 'fastify'
import {
  loadRuntimeConfig,
  type RuntimeConfig,
} from '../config/authConfig.js'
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
import { registerMonitoringWebsocket } from '../websocket/monitoringWs.js'

export interface CreateServerOptions {
  getConfig?: () => RuntimeConfig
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

  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
  })

  app.register(fastifyCookie)
  app.register(fastifyWebsocket)

  app.setErrorHandler((error, _request, reply) => {
    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500
    const message =
      error instanceof Error ? error.message : 'Terjadi kesalahan pada server.'
    return reply.status(statusCode).send({
      success: false,
      code: statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
      message,
    })
  })

  app.register(async (instance) => {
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
