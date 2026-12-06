import fs from 'node:fs'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'

/**
 * Menyajikan hasil build web dari server API.
 *
 * Sebelum `v1.0.0` server hanya berisi API: `npm run build` menghasilkan
 * `apps/web/dist`, tetapi tidak ada yang menyajikannya sehingga pengguna harus
 * menjalankan Vite dev server terpisah. Sekarang satu proses, satu port:
 * UI dan API di `http://127.0.0.1:8080`.
 */

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

export interface StaticWebOptions {
  /** Folder hasil `vite build` (biasanya `apps/web/dist`). */
  distDir: string
}

export interface StaticWebResult {
  enabled: boolean
  root?: string
}

function contentTypeFor(filePath: string): string {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream'
}

/**
 * Daftarkan handler penyajian web. Mengembalikan `enabled: false` bila hasil
 * build belum ada, sehingga server tetap bisa dipakai sebagai API saja
 * (mis. saat pengembangan dengan Vite dev server).
 */
export function registerStaticWeb(
  app: FastifyInstance,
  options: StaticWebOptions,
): StaticWebResult {
  const root = path.resolve(options.distDir)
  const indexFile = path.join(root, 'index.html')

  if (!fs.existsSync(indexFile)) {
    return { enabled: false }
  }

  app.get('/*', async (request, reply) => {
    const rawUrl = (request.raw.url ?? '/').split('?')[0] ?? '/'
    let urlPath: string
    try {
      urlPath = decodeURIComponent(rawUrl)
    } catch {
      urlPath = '/'
    }

    // API & WebSocket tidak boleh ditelan fallback SPA.
    if (urlPath === '/api' || urlPath.startsWith('/api/') || urlPath.startsWith('/ws')) {
      return reply.status(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: 'Endpoint tidak ditemukan.',
      })
    }

    const relative = urlPath.replace(/^\/+/, '')
    const candidate = path.resolve(root, relative)
    const insideRoot = candidate === root || candidate.startsWith(`${root}${path.sep}`)
    const isFile = insideRoot && relative !== '' && fs.existsSync(candidate) && fs.statSync(candidate).isFile()

    // Rute tanpa berkas (mis. `/connections`, `/query`) dilayani index.html
    // supaya router sisi klien menanganinya.
    const filePath = isFile ? candidate : indexFile
    const isHashedAsset = isFile && urlPath.startsWith('/assets/')

    try {
      const body = await fs.promises.readFile(filePath)
      reply.header('content-type', contentTypeFor(filePath))
      reply.header(
        'cache-control',
        isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
      )
      reply.header('x-content-type-options', 'nosniff')
      return reply.send(body)
    } catch {
      reply.header('content-type', 'text/html; charset=utf-8')
      return reply
        .status(500)
        .send('<!doctype html><h1>DataPro</h1><p>Gagal membaca hasil build web. Jalankan <code>npm run build</code>.</p>')
    }
  })

  return { enabled: true, root }
}

/** Folder hasil build web relatif terhadap root repo. */
export function resolveWebDistDir(repoRoot: string): string {
  const fromEnv = process.env.DATAPRO_WEB_DIST
  return fromEnv ? path.resolve(fromEnv) : path.join(repoRoot, 'apps', 'web', 'dist')
}
