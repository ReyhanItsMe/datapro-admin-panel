import fs from 'node:fs'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { pluginMusicService } from '../services/pluginMusicService.js'
import { pluginService } from '../services/pluginService.js'

const togglePluginSchema = z.object({
  enabled: z.boolean(),
})

const createPluginSchema = z.object({
  id: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(80),
  version: z.string().trim().min(1).max(24).default('1.0.0'),
  description: z.string().trim().min(2).max(240),
  permissions: z.array(z.string().trim()).default([]),
})

const uploadTrackSchema = z.object({
  filename: z.string().trim().min(5).max(160),
  contentBase64: z.string().min(1),
})

export function registerPluginRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get('/api/v1/plugins', { preHandler: requireAuth }, async () => {
    const config = getConfig()
    return {
      success: true,
      data: pluginService.list(config),
    }
  })

  app.patch<{ Params: { id: string } }>(
    '/api/v1/plugins/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = togglePluginSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Field enabled (boolean) wajib diisi.',
        })
      }

      const config = getConfig()
      const updated = pluginService.toggle(
        config,
        request.params.id,
        parsed.data.enabled,
      )
      if (!updated) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Plugin tidak ditemukan.',
        })
      }

      return {
        success: true,
        data: updated,
      }
    },
  )

  app.post('/api/v1/plugins', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = createPluginSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Manifest plugin tidak valid.',
      })
    }

    const config = getConfig()
    try {
      const created = pluginService.register(config, parsed.data)
      return reply.status(201).send({
        success: true,
        data: created,
      })
    } catch (error) {
      return reply.status(400).send({
        success: false,
        code: 'PLUGIN_ERROR',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal mendaftarkan plugin.',
      })
    }
  })

  app.delete<{ Params: { id: string } }>(
    '/api/v1/plugins/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const deleted = pluginService.remove(config, request.params.id)
        if (!deleted) {
          return reply.status(404).send({
            success: false,
            code: 'NOT_FOUND',
            message: 'Plugin tidak ditemukan.',
          })
        }
        return {
          success: true,
          data: { deleted: true },
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menghapus plugin.',
        })
      }
    },
  )

  app.get(
    '/api/v1/plugins/music-player/tracks',
    { preHandler: requireAuth },
    async () => {
      return {
        success: true,
        data: await pluginMusicService.listTracks(),
      }
    },
  )

  app.post(
    '/api/v1/plugins/music-player/tracks',
    { preHandler: requireAuth, bodyLimit: 32 * 1024 * 1024 },
    async (request, reply) => {
      const parsed = uploadTrackSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Data upload MP3 tidak valid.',
        })
      }

      try {
        const created = await pluginMusicService.saveTrack(
          parsed.data.filename,
          parsed.data.contentBase64,
        )
        return reply.status(201).send({
          success: true,
          data: created,
        })
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'MUSIC_UPLOAD_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menyimpan file MP3 ke folder plugin.',
        })
      }
    },
  )

  app.get<{ Params: { filename: string } }>(
    '/api/v1/plugins/music-player/tracks/:filename/cover',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const cover = await pluginMusicService.getTrackCover(
          request.params.filename,
        )
        if (!cover) {
          return reply.status(404).send({
            success: false,
            code: 'NOT_FOUND',
            message: 'Cover art tidak ditemukan.',
          })
        }
        return reply
          .code(200)
          .header('Content-Type', cover.format)
          .header('Cache-Control', 'private, max-age=3600')
          .send(Buffer.from(cover.data))
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'MUSIC_COVER_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal membaca cover art.',
        })
      }
    },
  )

  app.get<{ Params: { filename: string } }>(
    '/api/v1/plugins/music-player/tracks/:filename',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const filePath = pluginMusicService.resolveTrackPath(
          request.params.filename,
        )
        if (!fs.existsSync(filePath)) {
          return reply.status(404).send({
            success: false,
            code: 'NOT_FOUND',
            message: 'File MP3 tidak ditemukan.',
          })
        }

        const stat = fs.statSync(filePath)
        const total = stat.size
        const range = request.headers.range

        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
          if (!match) {
            return reply
              .status(416)
              .header('Content-Range', `bytes */${total}`)
              .send()
          }

          const start = match[1] ? Number.parseInt(match[1], 10) : 0
          const end = match[2]
            ? Math.min(Number.parseInt(match[2], 10), total - 1)
            : total - 1

          if (
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start < 0 ||
            start >= total ||
            start > end
          ) {
            return reply
              .status(416)
              .header('Content-Range', `bytes */${total}`)
              .send()
          }

          const chunkSize = end - start + 1
          const stream = fs.createReadStream(filePath, { start, end })
          return reply
            .code(206)
            .header('Content-Type', 'audio/mpeg')
            .header('Accept-Ranges', 'bytes')
            .header('Content-Range', `bytes ${start}-${end}/${total}`)
            .header('Content-Length', chunkSize)
            .send(stream)
        }

        const stream = fs.createReadStream(filePath)
        return reply
          .code(200)
          .header('Content-Type', 'audio/mpeg')
          .header('Accept-Ranges', 'bytes')
          .header('Content-Length', total)
          .send(stream)
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'MUSIC_STREAM_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal memutar file MP3.',
        })
      }
    },
  )

  app.delete<{ Params: { filename: string } }>(
    '/api/v1/plugins/music-player/tracks/:filename',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        const deleted = pluginMusicService.deleteTrack(request.params.filename)
        if (!deleted) {
          return reply.status(404).send({
            success: false,
            code: 'NOT_FOUND',
            message: 'File MP3 tidak ditemukan.',
          })
        }
        return {
          success: true,
          data: { deleted: true },
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'MUSIC_DELETE_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal menghapus file MP3.',
        })
      }
    },
  )
}
