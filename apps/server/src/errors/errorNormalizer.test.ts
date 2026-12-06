import { describe, expect, it } from 'vitest'
import { ZodError, z } from 'zod'
import { AppError } from './appError.js'
import { buildErrorBody, normalizeError } from './errorNormalizer.js'

function makeConfigError(message: string): Error {
  const error = new Error(message)
  ;(error as Error & { code?: string }).code = 'ECONNREFUSED'
  return error
}

describe('errorNormalizer', () => {
  it('meneruskan AppError apa adanya beserta code dan statusCode', () => {
    const normalized = normalizeError(
      AppError.conflict('Nama tabel sudah dipakai.'),
    )
    expect(normalized).toEqual({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'Nama tabel sudah dipakai.',
    })
  })

  it('memetakan ZodError menjadi 400 dengan daftar field', () => {
    const schema = z.object({ host: z.string().min(1), port: z.number() })
    const parsed = schema.safeParse({ host: '', port: 'x' })
    expect(parsed.success).toBe(false)
    const normalized = normalizeError(parsed.error as ZodError)
    expect(normalized.statusCode).toBe(400)
    expect(normalized.code).toBe('VALIDATION_ERROR')
    expect(Array.isArray(normalized.details)).toBe(true)
    const details = normalized.details as Array<{ path: string }>
    expect(details.map((item) => item.path)).toContain('host')
    expect(details.map((item) => item.path)).toContain('port')
  })

  it('memetakan kode driver database menjadi pesan ramah pengguna', () => {
    expect(normalizeError(makeConfigError('connect ECONNREFUSED 10.0.0.5'))).toMatchObject({
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
    })

    const pgAuth = Object.assign(new Error('password authentication failed'), {
      code: '28P01',
    })
    expect(normalizeError(pgAuth)).toMatchObject({
      code: 'DATABASE_AUTH_FAILED',
      statusCode: 502,
    })

    const duplicate = Object.assign(new Error('Duplicate entry'), {
      code: 'ER_DUP_ENTRY',
    })
    expect(normalizeError(duplicate)).toMatchObject({
      code: 'CONFLICT',
      statusCode: 409,
    })

    const missingTable = Object.assign(new Error('no such table: users'), {
      code: '42P01',
    })
    expect(normalizeError(missingTable)).toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    })

    const syntax = Object.assign(new Error('syntax error at or near "SELEC"'), {
      code: '42601',
    })
    expect(normalizeError(syntax)).toMatchObject({
      code: 'DATABASE_QUERY_FAILED',
      statusCode: 400,
    })
  })

  it('meredaksi kredensial pada detail cause maupun pesan error', () => {
    const error = Object.assign(
      new Error('Access denied for mysql://root:s3cr3t@db.local:3306/app'),
      { code: 'ER_ACCESS_DENIED_ERROR' },
    )
    const normalized = normalizeError(error)
    const serialized = JSON.stringify(normalized)
    expect(serialized).not.toContain('s3cr3t')
    expect(normalized.code).toBe('DATABASE_AUTH_FAILED')
  })

  it('menghormati statusCode numerik milik error pihak ketiga', () => {
    const fastifyLike = Object.assign(new Error('Request body too large'), {
      statusCode: 413,
    })
    expect(normalizeError(fastifyLike)).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
    })
  })

  it('memberi fallback 500 tanpa membocorkan detail untuk nilai non-Error', () => {
    expect(normalizeError('boom')).toEqual({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi kesalahan pada server.',
    })
  })

  it('membangun envelope JSON standar dengan requestId opsional', () => {
    const body = buildErrorBody(
      { statusCode: 404, code: 'NOT_FOUND', message: 'Tidak ada.' },
      'req-123',
    )
    expect(body).toEqual({
      success: false,
      code: 'NOT_FOUND',
      message: 'Tidak ada.',
      requestId: 'req-123',
    })
  })
})
