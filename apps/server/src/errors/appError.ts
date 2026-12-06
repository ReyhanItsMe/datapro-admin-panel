/**
 * Hierarki error terstruktur untuk seluruh REST API DataPro.
 *
 * Tujuan:
 * - Setiap kegagalan yang disengaja (operational error) membawa `code` mesin yang
 *   stabil sehingga frontend dapat menerjemahkan pesan tanpa mencocokkan teks.
 * - `expose` menentukan apakah pesan aman dikirim ke klien. Pesan internal
 *   (stack trace, detail driver mentah) tidak pernah diekspos.
 */
export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'CSRF_INVALID'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'REQUEST_TIMEOUT'
  | 'DATABASE_UNAVAILABLE'
  | 'DATABASE_AUTH_FAILED'
  | 'DATABASE_QUERY_FAILED'
  | 'CONFIGURATION_ERROR'
  | 'INTERNAL_SERVER_ERROR'

/** Status HTTP bawaan untuk setiap kode error. */
export const DEFAULT_STATUS_BY_CODE: Record<AppErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  CSRF_INVALID: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  REQUEST_TIMEOUT: 504,
  DATABASE_UNAVAILABLE: 503,
  DATABASE_AUTH_FAILED: 502,
  DATABASE_QUERY_FAILED: 400,
  CONFIGURATION_ERROR: 500,
  INTERNAL_SERVER_ERROR: 500,
}

export interface AppErrorOptions {
  /** Override status HTTP bila semantik route membutuhkan status berbeda. */
  statusCode?: number
  /** Detail tambahan yang aman dikirim ke klien (mis. daftar field invalid). */
  details?: unknown
  /** Error asli penyebab, disimpan untuk logging (tidak dikirim ke klien). */
  cause?: unknown
  /** Default `true` untuk error operasional. */
  expose?: boolean
}

export interface AppErrorBody {
  success: false
  code: AppErrorCode
  message: string
  details?: unknown
  requestId?: string
}

export class AppError extends Error {
  readonly code: AppErrorCode
  readonly statusCode: number
  readonly details?: unknown
  readonly expose: boolean

  constructor(code: AppErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'AppError'
    this.code = code
    this.statusCode = options.statusCode ?? DEFAULT_STATUS_BY_CODE[code]
    this.details = options.details
    this.expose = options.expose ?? true
  }

  static badRequest(message: string, details?: unknown): AppError {
    return new AppError('VALIDATION_ERROR', message, { details })
  }

  static validation(message: string, details?: unknown): AppError {
    return new AppError('VALIDATION_ERROR', message, { details })
  }

  static unauthorized(
    message = 'Sesi belum aktif atau sudah berakhir. Silakan login.',
  ): AppError {
    return new AppError('UNAUTHORIZED', message)
  }

  static csrfInvalid(
    message = 'Token CSRF tidak valid atau tidak cocok.',
  ): AppError {
    return new AppError('CSRF_INVALID', message)
  }

  static forbidden(message = 'Aksi ini tidak diizinkan.'): AppError {
    return new AppError('FORBIDDEN', message)
  }

  static notFound(message = 'Data yang diminta tidak ditemukan.'): AppError {
    return new AppError('NOT_FOUND', message)
  }

  static conflict(message: string, details?: unknown): AppError {
    return new AppError('CONFLICT', message, { details })
  }

  static rateLimited(message: string, retryAfterSeconds: number): AppError {
    return new AppError('RATE_LIMITED', message, {
      details: { retryAfterSeconds },
    })
  }

  static timeout(
    message = 'Operasi melewati batas waktu yang diizinkan.',
  ): AppError {
    return new AppError('REQUEST_TIMEOUT', message)
  }

  static databaseUnavailable(
    message = 'Server database tidak dapat dihubungi.',
    cause?: unknown,
  ): AppError {
    return new AppError('DATABASE_UNAVAILABLE', message, { cause })
  }

  static databaseAuthFailed(
    message = 'Kredensial database ditolak oleh server.',
    cause?: unknown,
  ): AppError {
    return new AppError('DATABASE_AUTH_FAILED', message, { cause })
  }

  static queryFailed(message: string, cause?: unknown): AppError {
    return new AppError('DATABASE_QUERY_FAILED', message, { cause })
  }

  static configuration(message: string): AppError {
    return new AppError('CONFIGURATION_ERROR', message)
  }

  static internal(
    message = 'Terjadi kesalahan pada server.',
    cause?: unknown,
  ): AppError {
    return new AppError('INTERNAL_SERVER_ERROR', message, {
      cause,
      expose: false,
    })
  }

  /** Bentuk respons JSON standar DataPro untuk error ini. */
  toBody(requestId?: string): AppErrorBody {
    const body: AppErrorBody = {
      success: false,
      code: this.code,
      message: this.message,
    }
    if (this.details !== undefined) {
      body.details = this.details
    }
    if (requestId) {
      body.requestId = requestId
    }
    return body
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError
}
