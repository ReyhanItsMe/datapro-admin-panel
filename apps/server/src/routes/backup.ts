import fs from 'node:fs'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { backupService } from '../services/backupService.js'

const createBackupSchema = z.object({
  connectionId: z.string().trim().min(1),
  database: z.string().trim().optional(),
  scope: z
    .enum(['Full Database', 'Selected Tables'])
    .optional()
    .default('Full Database'),
  tables: z.array(z.string()).optional(),
  mode: z.enum(['logical', 'native']).optional().default('logical'),
})

const createScheduleSchema = z.object({
  connectionId: z.string().trim().min(1),
  database: z.string().trim().optional(),
  scope: z
    .enum(['Full Database', 'Selected Tables'])
    .optional()
    .default('Full Database'),
  tables: z.array(z.string()).optional(),
  interval: z.enum(['hourly', 'every6h', 'daily', 'weekly']).default('daily'),
})

const toggleScheduleSchema = z.object({
  enabled: z.boolean(),
})

export function registerBackupRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/backup/capabilities', { preHandler: requireAuth }, async () => {
    const capabilities = await backupService.getCapabilities()
    return {
      success: true,
      data: capabilities,
    }
  })

  app.get('/api/v1/backup', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    return {
      success: true,
      data: backupService.list(config),
    }
  })

  app.post('/api/v1/backup', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createBackupSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Input backup tidak valid.',
      })
    }

    const config = getConfig()
    try {
      const created = await backupService.create(config, parsed.data)
      return reply.status(201).send({
        success: true,
        data: created,
      })
    } catch (error) {
      return reply.status(400).send({
        success: false,
        code: 'BACKUP_FAILED',
        message:
          error instanceof Error ? error.message : 'Gagal membuat backup.',
      })
    }
  })

  app.post<{ Params: { id: string } }>(
    '/api/v1/backup/:id/restore',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const result = await backupService.restore(config, request.params.id)
        return {
          success: true,
          data: result,
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'RESTORE_FAILED',
          message:
            error instanceof Error ? error.message : 'Gagal me-restore backup.',
        })
      }
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/backup/:id/download',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const { record, filePath } = backupService.getBackupFile(
          config,
          request.params.id,
        )
        const stream = fs.createReadStream(filePath)
        return reply
          .header(
            'Content-Disposition',
            `attachment; filename="${record.fileName}"`,
          )
          .type('application/octet-stream')
          .send(stream)
      } catch (error) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message:
            error instanceof Error
              ? error.message
              : 'File backup tidak ditemukan.',
        })
      }
    },
  )

  app.delete<{ Params: { id: string } }>(
    '/api/v1/backup/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const deleted = backupService.remove(config, request.params.id)
      if (!deleted) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Arsip backup tidak ditemukan.',
        })
      }
      return {
        success: true,
        data: { deleted: true },
      }
    },
  )

  app.get('/api/v1/backup/schedules', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    return {
      success: true,
      data: backupService.listSchedules(config),
    }
  })

  app.post(
    '/api/v1/backup/schedules',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = createScheduleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Jadwal backup tidak valid.',
        })
      }

      const config = getConfig()
      try {
        const created = backupService.createSchedule(config, parsed.data)
        return reply.status(201).send({
          success: true,
          data: created,
        })
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'SCHEDULE_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal membuat jadwal backup.',
        })
      }
    },
  )

  app.patch<{ Params: { id: string } }>(
    '/api/v1/backup/schedules/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = toggleScheduleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Field enabled wajib boolean.',
        })
      }
      const updated = backupService.toggleSchedule(
        getConfig(),
        request.params.id,
        parsed.data.enabled,
      )
      if (!updated) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Jadwal backup tidak ditemukan.',
        })
      }
      return { success: true, data: updated }
    },
  )

  app.post<{ Params: { id: string } }>(
    '/api/v1/backup/schedules/:id/run',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const snapshot = await backupService.runScheduleNow(
          getConfig(),
          request.params.id,
        )
        return reply.status(201).send({ success: true, data: snapshot })
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'BACKUP_FAILED',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menjalankan jadwal backup.',
        })
      }
    },
  )

  app.delete<{ Params: { id: string } }>(
    '/api/v1/backup/schedules/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const deleted = backupService.deleteSchedule(
        getConfig(),
        request.params.id,
      )
      if (!deleted) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Jadwal backup tidak ditemukan.',
        })
      }
      return { success: true, data: { deleted: true } }
    },
  )
}
