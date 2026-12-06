/**
 * Pemformat log untuk manusia.
 *
 * Pino menulis JSON satu baris per kejadian — bagus untuk mesin, menyakitkan
 * untuk mata. Modul ini mengubah entri JSON menjadi baris terminal yang ringkas:
 *
 *   `15:04:09  HTTP   GET     /api/v1/auth/me                    200   18ms`
 *   `15:04:12  ERROR  Gagal memuat koneksi "mysql-prod"          code=DB_UNREACHABLE`
 *   `15:04:12  WARN   Port 8080 sudah dipakai`
 *
 * Semua fungsi di sini murni (tanpa I/O) supaya bisa diuji langsung.
 */

export type LogFormat = 'pretty' | 'json'

export interface LogEntry {
  level?: number
  time?: number | string
  msg?: string
  [key: string]: unknown
}

export interface RequestFields {
  method: string
  path: string
  status: number
  ms: number
}

export interface FormatOptions {
  /** Pakai kode warna ANSI. Default: tidak (aman untuk file/pipe). */
  color?: boolean
  /** Dipakai bila entri tidak punya `time`. */
  now?: Date
  /**
   * Sembunyikan pesan "Server listening at …" dari Fastify, karena banner
   * startup sudah mencetak URL-nya.
   */
  hideListenMessage?: boolean
}

const RESET = '\u001b[0m'
const DIM = '\u001b[2m'
const RED = '\u001b[31m'
const GREEN = '\u001b[32m'
const YELLOW = '\u001b[33m'
const CYAN = '\u001b[36m'
const MAGENTA = '\u001b[35m'

const LEVEL_LABELS: Record<number, string> = {
  10: 'TRACE',
  20: 'DEBUG',
  30: 'INFO',
  40: 'WARN',
  50: 'ERROR',
  60: 'FATAL',
}

const LEVEL_COLORS: Record<number, string> = {
  10: DIM,
  20: DIM,
  30: CYAN,
  40: YELLOW,
  50: RED,
  60: MAGENTA,
}

/** Kunci yang tidak perlu diulang di badan baris. */
const HIDDEN_KEYS = new Set([
  'level',
  'time',
  'pid',
  'hostname',
  'msg',
  'request',
  'err',
  'v',
  'name',
  'reqId',
])

/** Lebar kolom pesan request sebelum dipotong. */
const PATH_WIDTH = 36
/** Baris stack trace maksimum yang ditampilkan. */
const MAX_STACK_LINES = 8

export function levelLabel(level: number | undefined): string {
  return LEVEL_LABELS[level ?? 30] ?? 'INFO'
}

/** `15:04:09` dari epoch-ms (atau objek Date). */
export function formatClock(entry: LogEntry, fallback = new Date()): string {
  const date =
    typeof entry.time === 'number'
      ? new Date(entry.time)
      : typeof entry.time === 'string'
        ? new Date(entry.time)
        : fallback
  if (Number.isNaN(date.getTime())) return '--:--:--'
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** Potong teks dari kiri agar bagian akhir (endpoint) tetap terlihat. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  if (max <= 1) return text.slice(-max)
  return `…${text.slice(-(max - 1))}`
}

export function isRequestEntry(entry: LogEntry): boolean {
  const fields = entry.request
  if (typeof fields !== 'object' || fields === null) return false
  const candidate = fields as Partial<RequestFields>
  return typeof candidate.method === 'string' && typeof candidate.path === 'string'
}

function colorForStatus(status: number): string {
  if (status >= 500) return RED
  if (status >= 400) return YELLOW
  if (status >= 300) return CYAN
  return GREEN
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '-'
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.round(ms)}ms`
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return /\s/.test(value) ? JSON.stringify(value) : value
  if (value === null) return 'null'
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return '[objek]'
    }
  }
  return String(value)
}

function formatExtras(entry: LogEntry): string {
  const parts: string[] = []
  for (const key of Object.keys(entry).sort()) {
    if (HIDDEN_KEYS.has(key)) continue
    const value = entry[key]
    if (value === undefined) continue
    parts.push(`${key}=${formatValue(value)}`)
  }
  return parts.length > 0 ? `  ${parts.join(' ')}` : ''
}

function formatStack(entry: LogEntry, color: boolean): string {
  const error = entry.err
  if (typeof error !== 'object' || error === null) return ''
  const stack = (error as { stack?: unknown }).stack
  if (typeof stack !== 'string' || stack.length === 0) return ''

  const rawLines = stack.split('\n')
  // Baris pertama stack adalah header `Error: <pesan>` (sudah tampil di badan
  // log), bukan frame — buang supaya tidak dobel.
  const first = rawLines[0] ?? ''
  const isHeader = first.length > 0 && first === first.trimStart() && !first.trimStart().startsWith('at ')
  const lines = (isHeader ? rawLines.slice(1) : rawLines).slice(0, MAX_STACK_LINES)
  const indent = '           '
  const rendered = lines.map((line) => `${indent}${line.trim()}`).join('\n')
  return `\n${color ? DIM : ''}${rendered}${color ? RESET : ''}`
}

function formatRequestLine(entry: LogEntry, options: FormatOptions): string {
  const { color = false, now } = options
  const fields = entry.request as RequestFields
  const paint = (code: string) => (text: string) => (color ? `${code}${text}${RESET}` : text)

  const status = Number(fields.status)
  const method = String(fields.method).padEnd(6)
  const path = clip(String(fields.path), PATH_WIDTH).padEnd(PATH_WIDTH)
  const duration = formatDuration(Number(fields.ms)).padStart(6)
  const statusText = Number.isFinite(status)
    ? paint(colorForStatus(status))(String(status).padStart(3))
    : '  -'

  const head = `${paint(DIM)(formatClock(entry, now))}  ${paint(CYAN)('HTTP ')}  ${paint(DIM)(method)}${path}  ${statusText}${duration}`
  return `${head}${formatExtras(entry)}`
}

/**
 * Ubah satu entri log menjadi satu baris teks. Mengembalikan string kosong bila
 * entri tersebut sengaja tidak ditampilkan.
 */
export function formatLogEntry(entry: LogEntry, options: FormatOptions = {}): string {
  const { color = false, now, hideListenMessage = false } = options
  const level = entry.level ?? 30
  const message = typeof entry.msg === 'string' ? entry.msg : ''

  if (hideListenMessage && /^Server listening at /i.test(message)) return ''
  if (isRequestEntry(entry)) return formatRequestLine(entry, options)

  const paint = (code: string) => (text: string) => (color ? `${code}${text}${RESET}` : text)
  const clock = paint(DIM)(formatClock(entry, now))
  const badge = paint(LEVEL_COLORS[level] ?? CYAN)(levelLabel(level).padEnd(5))

  if (message.length === 0) {
    const extrasOnly = formatExtras(entry).trim()
    return `${clock}  ${badge}  ${extrasOnly || '(tanpa pesan)'}`
  }

  return `${clock}  ${badge}  ${message}${formatExtras(entry)}${formatStack(entry, color)}`
}

/**
 * Terjemahkan satu baris JSON pino menjadi output terminal. Baris yang bukan
 * JSON valid diteruskan apa adanya supaya tidak ada informasi yang hilang.
 */
export function formatLogLine(line: string, options: FormatOptions = {}): string | null {
  const trimmed = line.trim()
  if (trimmed.length === 0) return null

  let entry: LogEntry
  try {
    entry = JSON.parse(trimmed) as LogEntry
  } catch {
    return trimmed
  }

  const formatted = formatLogEntry(entry, options)
  return formatted.length === 0 ? null : formatted
}
