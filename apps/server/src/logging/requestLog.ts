/**
 * Klasifikasi request untuk log akses.
 *
 * Tujuan: satu baris per request, dan aset statis (JS/CSS/font/gambar) tidak
 * membanjiri terminal — sebuah halaman dashboard memuat puluhan berkas, dan
 * mencatat semuanya membuat log aplikasi tidak terbaca.
 */

export type RequestLogLevel = 'debug' | 'info' | 'error'

const STATIC_PREFIXES = ['/assets/', '/images/', '/fonts/', '/static/']
const STATIC_EXTENSIONS = /\.(?:js|mjs|css|map|woff2?|ttf|otf|eot|svg|png|jpe?g|webp|gif|ico|avif)$/i

/** Buang query string: bisa memuat token/nilai sensitif yang tak perlu masuk log. */
export function stripQuery(url: string): string {
  const queryIndex = url.indexOf('?')
  const hashIndex = url.indexOf('#')
  const cut = [queryIndex, hashIndex].filter((index) => index >= 0)
  return cut.length > 0 ? url.slice(0, Math.min(...cut)) : url
}

export function isStaticAsset(url: string): boolean {
  const path = stripQuery(url)
  if (STATIC_PREFIXES.some((prefix) => path.startsWith(prefix))) return true
  return STATIC_EXTENSIONS.test(path)
}

/**
 * - `5xx` → `error` (selalu tampil, dengan warna merah)
 * - aset statis yang sukses → `debug` (hanya terlihat pada `LOG_LEVEL=debug`)
 * - sisanya → `info`
 */
export function resolveRequestLevel(status: number, url: string): RequestLogLevel {
  if (status >= 500) return 'error'
  if (status < 400 && isStaticAsset(url)) return 'debug'
  return 'info'
}

export interface RequestLogInput {
  method: string
  url: string
  status: number
  durationMs: number
}

export interface RequestLogEntry {
  level: RequestLogLevel
  /** Nilai yang dikirim ke logger sebagai `request`. */
  fields: { method: string; path: string; status: number; ms: number }
  /** `true` bila request ini hanya terlihat pada level debug. */
  quiet: boolean
}

export function describeRequest(input: RequestLogInput): RequestLogEntry {
  const path = stripQuery(input.url)
  const level = resolveRequestLevel(input.status, input.url)
  return {
    level,
    quiet: level === 'debug',
    fields: {
      method: input.method.toUpperCase(),
      path,
      status: input.status,
      ms: Math.max(0, Math.round(input.durationMs)),
    },
  }
}
