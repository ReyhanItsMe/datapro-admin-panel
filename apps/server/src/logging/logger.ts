/**
 * Pembuatan logger aplikasi.
 *
 * Dua mode output, dipilih otomatis:
 * - **pretty** (bawaan saat stdout berupa terminal): baris ringkas untuk dibaca manusia
 * - **json** (bawaan saat output di-pipe/ke file, mis. Docker & systemd): JSON satu baris
 *
 * Paksa salah satunya dengan `LOG_FORMAT=pretty|json`. Level diatur `LOG_LEVEL`
 * (`trace|debug|info|warn|error|fatal`).
 */

import os from 'node:os'
import { Writable } from 'node:stream'
import pino from 'pino'
import { createLoggerRedactOptions } from '../utils/secretRedactor.js'
import { formatLogLine, type LogFormat } from './logFormat.js'

export type { LogFormat }

export const LOG_FORMATS: readonly LogFormat[] = ['pretty', 'json']

export interface LoggerOptions {
  env?: NodeJS.ProcessEnv
  /** Default: `LOG_FORMAT`, atau `pretty` bila stdout terminal. */
  format?: LogFormat
  /** Default: `LOG_LEVEL` atau `info`. */
  level?: string
  /** Default: warna aktif bila terminal dan `NO_COLOR` tidak diset. */
  color?: boolean
  /** Buang pesan "Server listening at …" (banner sudah memuat URL). */
  hideListenMessage?: boolean
  /** Tujuan tulisan saat mode pretty. Default: `process.stdout`. */
  write?: (chunk: string) => void
  /** Dianggap terminal? Default: `process.stdout.isTTY`. */
  isTTY?: boolean
  /** Tujuan pino kustom (dipakai pengujian). */
  destination?: Writable
}

function parseFormat(value: string | undefined): LogFormat | null {
  if (!value) return null
  const normalized = value.trim().toLowerCase()
  return normalized === 'pretty' || normalized === 'json' ? normalized : null
}

/** `LOG_FORMAT` eksplisit menang; selain itu terminal → pretty, pipe → json. */
export function resolveLogFormat(env: NodeJS.ProcessEnv = process.env, isTTY = Boolean(process.stdout.isTTY)): LogFormat {
  return parseFormat(env.LOG_FORMAT) ?? (isTTY ? 'pretty' : 'json')
}

/** Warna hanya untuk terminal, dan dihormati oleh `NO_COLOR`. */
export function resolveColor(env: NodeJS.ProcessEnv = process.env, isTTY = Boolean(process.stdout.isTTY)): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '0') return true
  return isTTY && env.TERM !== 'dumb'
}

/**
 * Stream tujuan yang mengubah JSON pino menjadi baris terminal.
 *
 * Potongan data dari pino bisa berisi beberapa baris sekaligus (atau terpotong
 * di tengah baris), jadi sisa baris disimpan di buffer sampai newline berikutnya.
 */
export function createPrettyDestination(options: {
  color?: boolean
  hideListenMessage?: boolean
  write?: (chunk: string) => void
} = {}): Writable {
  const { color = false, hideListenMessage = false, write = (chunk: string) => void process.stdout.write(chunk) } = options

  let pending = ''
  const flushLine = (line: string) => {
    const formatted = formatLogLine(line, { color, hideListenMessage })
    if (formatted !== null) write(`${formatted}\n`)
  }

  return new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      pending += chunk.toString()
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) flushLine(line)
      callback()
    },
    final(callback) {
      if (pending.trim().length > 0) flushLine(pending)
      pending = ''
      callback()
    },
  })
}

export function createLogger(options: LoggerOptions = {}): pino.Logger {
  const env = options.env ?? process.env
  const isTTY = options.isTTY ?? Boolean(process.stdout.isTTY)
  const format = options.format ?? resolveLogFormat(env, isTTY)
  const color = options.color ?? resolveColor(env, isTTY)
  const level = options.level ?? env.LOG_LEVEL ?? 'info'

  const destination =
    options.destination ??
    (format === 'pretty'
      ? createPrettyDestination({ color, hideListenMessage: options.hideListenMessage ?? true, write: options.write })
      : pino.destination({ dest: 1, sync: true }))

  return pino(
    {
      level,
      redact: createLoggerRedactOptions(),
      base: format === 'pretty' ? undefined : { pid: process.pid, hostname: os.hostname() },
    },
    destination,
  )
}
