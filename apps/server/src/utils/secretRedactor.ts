/**
 * Redaksi kredensial terpusat (PRD §7 — "No plaintext credentials in logs").
 *
 * Dipakai oleh:
 * - `errors/errorNormalizer.ts` untuk membersihkan pesan error sebelum dikirim
 *   ke klien maupun ditulis ke log.
 * - `bootstrap/app.ts` untuk opsi `redact` pada logger Pino/Fastify.
 */
export const REDACTED = '[REDACTED]'
export const REDACTED_PRIVATE_KEY = '[REDACTED PRIVATE KEY]'

/** Nama field yang dianggap sensitif saat melakukan redaksi objek. */
export const SENSITIVE_KEY_PATTERN =
  /(pass(word|wd|phrase)?|pwd|secret|token|api[-_]?key|private[-_]?key|ssl[-_]?key|ssh[-_]?(secret|password)|credential|authorization|cookie)/i

const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g

/** `"password": "rahasia"`, `password=rahasia`, `secret: 'abc'` */
const KEY_VALUE_PAIR =
  /(\b(?:pass(?:word|wd)?|pwd|passphrase|secret|token|api[-_]?key|private[-_]?key|ssl[-_]?key|ssh[-_]?(?:secret|password))\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&}"']+)/gi

/** `postgres://user:rahasia@host:5432/db` */
const URI_CREDENTIALS = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)([^\s@/]*)@/gi

/** `?password=rahasia&token=abc` */
const QUERY_CREDENTIALS = /([?&](?:password|passwd|pwd|passphrase|secret|token|api[-_]?key)=)([^&\s"']+)/gi

/** Header `Authorization: Bearer <token>` */
const AUTHORIZATION_HEADER =
  /(\bauthorization\b\s*[:=]\s*)(?:(bearer|basic|digest|token)\s+)?[A-Za-z0-9._~+/=-]+/gi

/** Header `Cookie:` / `Set-Cookie:` */
const COOKIE_HEADER = /(\b(?:set-)?cookie\b\s*:\s*)([^\r\n]+)/gi

/** `datapro_session=...; datapro_csrf=...` */
const COOKIE_PAIR =
  /(\b(?:datapro_session|datapro_csrf|session|sessionid|csrftoken)=)[^;,\s]+/gi

/**
 * Membersihkan seluruh kredensial yang dikenal dari sebuah string.
 * Aman dipanggil pada pesan error, URL koneksi, potongan config, dan log line.
 */
export function redactSecrets(input: string): string {
  if (!input) return input
  return input
    .replace(PRIVATE_KEY_BLOCK, REDACTED_PRIVATE_KEY)
    .replace(URI_CREDENTIALS, `$1${REDACTED}@`)
    .replace(QUERY_CREDENTIALS, `$1${REDACTED}`)
    .replace(AUTHORIZATION_HEADER, (_match, prefix: string, scheme?: string) =>
      scheme ? `${prefix}${scheme} ${REDACTED}` : `${prefix}${REDACTED}`,
    )
    .replace(COOKIE_HEADER, `$1${REDACTED}`)
    .replace(COOKIE_PAIR, `$1${REDACTED}`)
    .replace(KEY_VALUE_PAIR, (match, prefix: string) => {
      const value = match.slice(prefix.length)
      // Nilai kosong atau placeholder tetap dibiarkan agar pesan validasi terbaca.
      if (value === '""' || value === "''" || value === 'null') return match
      return `${prefix}${REDACTED}`
    })
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/**
 * Deep-redact berdasarkan nama key. Objek asli tidak dimutasi.
 * Nilai non-plain (Buffer, Date, class instance) dikembalikan apa adanya.
 */
export function redactObject<T>(value: T, depth = 0, seen = new WeakSet<object>()): T {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return typeof value === 'string' ? (redactSecrets(value) as unknown as T) : value
  }

  if (seen.has(value as object)) return REDACTED as unknown as T
  seen.add(value as object)

  if (Array.isArray(value)) {
    return value.map((item) => redactObject(item, depth + 1, seen)) as unknown as T
  }

  if (!isPlainObject(value)) return value

  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    result[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? REDACTED
      : redactObject(item, depth + 1, seen)
  }
  return result as unknown as T
}

/**
 * Path redaksi untuk logger Pino (Fastify).
 * Hanya berisi path yang dijamin valid sehingga Pino tidak melempar error.
 */
/** Field sensitif yang muncul langsung di akar objek log. */
const TOP_LEVEL_SENSITIVE_KEYS = [
  'password',
  'passwd',
  'pwd',
  'passphrase',
  'secret',
  'blowfishSecret',
  'token',
  'apiKey',
  'privateKey',
  'sslKey',
  'sshPassword',
  'sshSecret',
  'authorization',
  'cookie',
] as const

export const LOGGER_REDACT_PATHS: readonly string[] = [
  ...TOP_LEVEL_SENSITIVE_KEYS,
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwd',
  '*.pwd',
  '*.secret',
  '*.token',
  '*.apiKey',
  '*.privateKey',
  '*.sslKey',
  '*.sshPassword',
  '*.sshSecret',
]

export function createLoggerRedactOptions(): {
  paths: string[]
  censor: string
} {
  return { paths: [...LOGGER_REDACT_PATHS], censor: REDACTED }
}
