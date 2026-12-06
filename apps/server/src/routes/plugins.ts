import fs from 'node:fs'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { pluginLoaderService } from '../services/pluginLoaderService.js'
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

  app.post<{ Params: { id: string } }>(
    '/api/v1/plugins/:id/trust',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      try {
        const updated = pluginService.trust(config, request.params.id)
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
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_SECURITY_BLOCKED',
          message:
            error instanceof Error
              ? error.message
              : 'Plugin gagal diaudit keamanannya.',
        })
      }
    },
  )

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
      try {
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
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_SECURITY_BLOCKED',
          message:
            error instanceof Error
              ? error.message
              : 'Plugin diblokir oleh kebijakan keamanan.',
        })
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

  // Sandboxed Dynamic Plugin Client Bundle
  app.get<{ Params: { id: string } }>(
    '/api/v1/plugins/runtime/:id/client.js',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const plugin = pluginService.getById(config, request.params.id)
      if (!plugin) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Plugin tidak ditemukan.',
        })
      }
      if (!plugin.enabled || !plugin.trusted) {
        return reply.status(403).send({
          success: false,
          code: 'PLUGIN_UNTRUSTED',
          message: 'Plugin belum di-trust atau sedang nonaktif.',
        })
      }
      if (plugin.security && !plugin.security.safe) {
        return reply.status(403).send({
          success: false,
          code: 'PLUGIN_SECURITY_BLOCKED',
          message:
            plugin.security.criticalIssues[0] ??
            'Plugin diblokir oleh Security Scanner.',
        })
      }
      const rootAbs = pluginService.resolvePluginRootAbs(plugin)
      if (!rootAbs) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_ERROR',
          message: 'Direktori plugin tidak valid.',
        })
      }

      try {
        const bundle = await pluginLoaderService.compileClientBundle(
          plugin,
          rootAbs,
        )
        return reply
          .header('Content-Type', 'application/javascript; charset=utf-8')
          .header('X-Content-Type-Options', 'nosniff')
          .send(bundle)
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_COMPILE_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal mengompilasi client plugin.',
        })
      }
    },
  )

  // Sandboxed Dynamic Plugin Server Route Dispatcher
  app.all<{ Params: { id: string; '*': string } }>(
    '/api/v1/plugins/runtime/:id/*',
    { preHandler: requireAuth },
    async (request, reply) => {
      const config = getConfig()
      const plugin = pluginService.getById(config, request.params.id)
      if (!plugin) {
        return reply.status(404).send({
          success: false,
          code: 'NOT_FOUND',
          message: 'Plugin tidak ditemukan.',
        })
      }
      if (!plugin.enabled || !plugin.trusted) {
        return reply.status(403).send({
          success: false,
          code: 'PLUGIN_UNTRUSTED',
          message: 'Plugin belum di-trust atau sedang nonaktif.',
        })
      }
      if (plugin.security && !plugin.security.safe) {
        return reply.status(403).send({
          success: false,
          code: 'PLUGIN_SECURITY_BLOCKED',
          message:
            plugin.security.criticalIssues[0] ??
            'Plugin diblokir oleh Security Scanner.',
        })
      }
      const rootAbs = pluginService.resolvePluginRootAbs(plugin)
      if (!rootAbs) {
        return reply.status(400).send({
          success: false,
          code: 'PLUGIN_ERROR',
          message: 'Direktori plugin tidak valid.',
        })
      }

      const subPath = `/${(request.params['*'] ?? '').replace(/^\/+/, '')}`
      try {
        const out = await pluginLoaderService.executeServerRoute(
          config,
          plugin,
          rootAbs,
          {
            method: request.method,
            path: subPath,
            query: (request.query as Record<string, unknown>) ?? {},
            body: request.body,
          },
        )
        return reply.status(out.statusCode).send({
          success: true,
          data: out.data,
        })
      } catch (error) {
        const statusCode =
          typeof (error as { statusCode?: unknown }).statusCode === 'number'
            ? (error as { statusCode: number }).statusCode
            : 400
        return reply.status(statusCode).send({
          success: false,
          code: statusCode === 408 ? 'PLUGIN_TIMEOUT' : 'PLUGIN_RUNTIME_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal mengeksekusi route plugin di sandbox.',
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
