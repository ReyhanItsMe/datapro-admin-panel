import { ZodError } from 'zod'
import { redactSecrets } from '../utils/secretRedactor.js'
import {
  AppError,
  DEFAULT_STATUS_BY_CODE,
  isAppError,
  type AppErrorCode,
} from './appError.js'

export interface NormalizedError {
  statusCode: number
  code: AppErrorCode
  message: string
  details?: unknown
}

interface MappedError {
  code: AppErrorCode
  message: string
  statusCode?: number
  /** Sertakan pesan asli (sudah diredaksi) sebagai `details.cause`. */
  includeCause?: boolean
}

/**
 * Peta kode error driver database & error sistem operasi/node ke kode API.
 * Referensi: MySQL/MariaDB `ER_*`/SQLSTATE, PostgreSQL SQLSTATE, SQLite, MongoDB.
 */
const DRIVER_ERROR_MAP: Record<string, MappedError> = {
  // --- Konektivitas ---
  ECONNREFUSED: {
    code: 'DATABASE_UNAVAILABLE',
    statusCode: 503,
    message:
      'Server database menolak koneksi. Pastikan host, port, dan service database aktif.',
    includeCause: true,
  },
  ECONNRESET: {
    code: 'DATABASE_UNAVAILABLE',
    statusCode: 503,
    message: 'Koneksi ke server database terputus.',
    includeCause: true,
  },
  ENOTFOUND: {
    code: 'DATABASE_UNAVAILABLE',
    statusCode: 503,
    message: 'Host database tidak ditemukan. Periksa kembali alamat server.',
    includeCause: true,
  },
  EAI_AGAIN: {
    code: 'DATABASE_UNAVAILABLE',
    statusCode: 503,
    message: 'Resolusi DNS host database gagal sementara. Coba lagi.',
    includeCause: true,
  },
  ETIMEDOUT: {
    code: 'REQUEST_TIMEOUT',
    statusCode: 504,
    message: 'Operasi ke server database melewati batas waktu.',
    includeCause: true,
  },
  ESOCKETTIMEDOUT: {
    code: 'REQUEST_TIMEOUT',
    statusCode: 504,
    message: 'Operasi ke server database melewati batas waktu.',
    includeCause: true,
  },
  PROTOCOL_CONNECTION_LOST: {
    code: 'DATABASE_UNAVAILABLE',
    statusCode: 503,
    message: 'Sesi database terputus oleh server.',
    includeCause: true,
  },
  ENOENT: {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Berkas atau direktori tidak ditemukan.',
    includeCause: true,
  },
  EACCES: {
    code: 'FORBIDDEN',
    statusCode: 403,
    message: 'Akses ke berkas ditolak karena izin sistem file.',
    includeCause: true,
  },
  EPERM: {
    code: 'FORBIDDEN',
    statusCode: 403,
    message: 'Operasi berkas tidak diizinkan oleh sistem.',
    includeCause: true,
  },
  EISDIR: {
    code: 'VALIDATION_ERROR',
    statusCode: 400,
    message: 'Target adalah direktori, bukan berkas.',
  },
  EADDRINUSE: {
    code: 'CONFIGURATION_ERROR',
    statusCode: 503,
    message: 'Port sudah dipakai proses lain. Ubah `server.port` lalu restart.',
  },

  // --- Autentikasi database ---
  ER_ACCESS_DENIED_ERROR: {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Kredensial database ditolak. Periksa username/password.',
  },
  ER_DBACCESS_DENIED_ERROR: {
    code: 'FORBIDDEN',
    statusCode: 403,
    message: 'User database tidak memiliki akses ke database ini.',
  },
  '28P01': {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Password database salah menurut server.',
  },
  '28000': {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Kredensial database tidak valid menurut server.',
  },
  ER_NOT_SUPPORTED_AUTH_MODE: {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Mode autentikasi user database tidak didukung driver.',
  },

  // --- Objek database tidak ditemukan ---
  '3D000': {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Database tidak ditemukan di server.',
  },
  ER_BAD_DB_ERROR: {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Database tidak ditemukan di server.',
  },
  ER_NO_SUCH_TABLE: {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Tabel yang diminta tidak ditemukan.',
  },
  '42P01': {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Tabel yang diminta tidak ditemukan.',
  },
  ER_BAD_FIELD_ERROR: {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Kolom yang diminta tidak ditemukan.',
  },
  '42703': {
    code: 'NOT_FOUND',
    statusCode: 404,
    message: 'Kolom yang diminta tidak ditemukan.',
  },

  // --- Konflik & constraint ---
  ER_DUP_ENTRY: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Data duplikat ditolak oleh constraint unik.',
    includeCause: true,
  },
  '23000': {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Operasi melanggar constraint tabel.',
    includeCause: true,
  },
  '23505': {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Data duplikat ditolak oleh constraint unik.',
    includeCause: true,
  },
  '23503': {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Operasi melanggar foreign key.',
    includeCause: true,
  },
  ER_ROW_IS_REFERENCED_2: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Baris masih direferensikan baris lain (foreign key).',
  },
  ER_TABLE_EXISTS_ERROR: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Tabel dengan nama tersebut sudah ada.',
  },
  '42P07': {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Objek dengan nama tersebut sudah ada.',
  },
  SQLITE_CONSTRAINT: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Operasi melanggar constraint SQLite.',
    includeCause: true,
  },
  SQLITE_BUSY: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Database SQLite sedang terkunci proses lain. Coba lagi.',
  },
  SQLITE_LOCKED: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Database SQLite terkunci. Coba lagi sesaat.',
  },
  SQLITE_CANTOPEN: {
    code: 'DATABASE_UNAVAILABLE',
    statusCode: 503,
    message: 'Berkas SQLite tidak dapat dibuka. Periksa path dan izinnya.',
    includeCause: true,
  },
  '11000': {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Dokumen duplikat ditolak MongoDB (unique index).',
  },
  E11000: {
    code: 'CONFLICT',
    statusCode: 409,
    message: 'Dokumen duplikat ditolak MongoDB (unique index).',
  },
  '18': {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Autentikasi MongoDB gagal.',
  },

  // --- Sintaks query ---
  ER_PARSE_ERROR: {
    code: 'DATABASE_QUERY_FAILED',
    statusCode: 400,
    message: 'Query gagal di-parse oleh server database.',
    includeCause: true,
  },
  '42601': {
    code: 'DATABASE_QUERY_FAILED',
    statusCode: 400,
    message: 'Query gagal di-parse oleh server database.',
    includeCause: true,
  },
  SQLITE_ERROR: {
    code: 'DATABASE_QUERY_FAILED',
    statusCode: 400,
    message: 'Query ditolak oleh engine SQLite.',
    includeCause: true,
  },
}

const STATUS_TO_CODE: Record<number, AppErrorCode> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  503: 'DATABASE_UNAVAILABLE',
  504: 'REQUEST_TIMEOUT',
}

function readErrorCode(error: Error): string | undefined {
  const raw = (error as Error & { code?: unknown }).code
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim()
  if (typeof raw === 'number') return String(raw)
  const sqlState = (error as Error & { sqlState?: unknown }).sqlState
  if (typeof sqlState === 'string' && sqlState.trim().length > 0) {
    return sqlState.trim()
  }
  return undefined
}

function mapZodError(error: ZodError): NormalizedError {
  return {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message: 'Data permintaan tidak valid.',
    details: error.issues.map((issue) => ({
      path: issue.path.map((segment) => String(segment)).join('.'),
      message: issue.message,
    })),
  }
}

/**
 * Mengubah error apa pun menjadi respons API yang konsisten dan aman.
 *
 * Urutan resolusi:
 * 1. `AppError` → dipakai apa adanya.
 * 2. `ZodError` → 400 `VALIDATION_ERROR` beserta daftar field bermasalah.
 * 3. Kode error driver database / errno Node → pesan ramah pengguna.
 * 4. Error dengan `statusCode` numerik (mis. error internal Fastify).
 * 5. Fallback 500 tanpa membocorkan detail internal.
 */
export function normalizeError(
  error: unknown,
  options: { fallbackMessage?: string } = {},
): NormalizedError {
  if (isAppError(error)) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: redactSecrets(error.message),
      ...(error.details === undefined ? {} : { details: error.details }),
    }
  }

  if (error instanceof ZodError) {
    return mapZodError(error)
  }

  if (error instanceof Error) {
    const driverCode = readErrorCode(error)
    if (driverCode) {
      const mapped = DRIVER_ERROR_MAP[driverCode]
      if (mapped) {
        const normalized: NormalizedError = {
          statusCode: mapped.statusCode ?? DEFAULT_STATUS_BY_CODE[mapped.code],
          code: mapped.code,
          message: mapped.message,
        }
        if (mapped.includeCause) {
          normalized.details = { cause: redactSecrets(error.message) }
        }
        return normalized
      }
    }

    const rawStatus = (error as Error & { statusCode?: unknown }).statusCode
    if (typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600) {
      const code =
        STATUS_TO_CODE[rawStatus] ??
        (rawStatus >= 500 ? 'INTERNAL_SERVER_ERROR' : 'VALIDATION_ERROR')
      return {
        statusCode: rawStatus,
        code,
        message:
          code === 'INTERNAL_SERVER_ERROR'
            ? (options.fallbackMessage ?? 'Terjadi kesalahan pada server.')
            : redactSecrets(error.message),
      }
    }

    // Error tak dikenal: pesan tetap dikirim (diredaksi) karena panel ini
    // dipakai admin tunggal yang butuh konteks kegagalan, namun tanpa stack.
    return {
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: redactSecrets(error.message) || fallbackServerMessage(options),
    }
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message: fallbackServerMessage(options),
  }
}

function fallbackServerMessage(options: { fallbackMessage?: string }): string {
  return options.fallbackMessage ?? 'Terjadi kesalahan pada server.'
}

/** Envelope JSON standar untuk error. */
export function buildErrorBody(
  normalized: NormalizedError,
  requestId?: string,
): {
  success: false
  code: AppErrorCode
  message: string
  details?: unknown
  requestId?: string
} {
  return {
    success: false,
    code: normalized.code,
    message: normalized.message,
    ...(normalized.details === undefined ? {} : { details: normalized.details }),
    ...(requestId ? { requestId } : {}),
  }
}

export { AppError, isAppError }
export type { AppErrorCode }
