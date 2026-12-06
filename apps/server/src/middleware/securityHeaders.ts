import type { FastifyInstance } from 'fastify'

export interface SecurityHeadersOptions {
  /** Matikan seluruh hook (dipakai pada pengujian tertentu). */
  enabled?: boolean
  /**
   * Prefix path yang tidak boleh di-cache browser/proxy.
   * Default: seluruh REST API `['/api/v1', '/ws']`.
   */
  noStorePathPrefixes?: string[]
  /** Value `Permissions-Policy`. Default menutup semua fitur sensitif. */
  permissionsPolicy?: string
}

const DEFAULT_NO_STORE_PREFIXES = ['/api/v1', '/ws']

const DEFAULT_PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), payment=(), usb=()'

/**
 * Hook header keamanan global untuk seluruh respons HTTP DataPro.
 *
 * Catatan desain:
 * - `X-Frame-Options: DENY` aman karena API tidak menyajikan HTML; UI plugin
 *   dirender oleh web app (origin sama) sehingga tidak terpengaruh.
 * - `Cross-Origin-Resource-Policy` sengaja tidak dipasang agar streaming media
 *   (musik/lampiran) dan berkas unduhan tetap bisa dibuka dari tab baru.
 */
export function registerSecurityHeaders(
  app: FastifyInstance,
  options: SecurityHeadersOptions = {},
): void {
  if (options.enabled === false) return

  const noStorePrefixes = options.noStorePathPrefixes ?? DEFAULT_NO_STORE_PREFIXES
  const permissionsPolicy =
    options.permissionsPolicy ?? DEFAULT_PERMISSIONS_POLICY

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('X-Frame-Options', 'DENY')
    reply.header('Referrer-Policy', 'no-referrer')
    reply.header('X-DNS-Prefetch-Control', 'off')
    reply.header('X-Permitted-Cross-Domain-Policies', 'none')
    reply.header('Permissions-Policy', permissionsPolicy)

    const url = request.url.split('?')[0] ?? ''
    if (noStorePrefixes.some((prefix) => url.startsWith(prefix))) {
      reply.header('Cache-Control', 'no-store, max-age=0')
      reply.header('Pragma', 'no-cache')
    }

    return payload
  })
}
