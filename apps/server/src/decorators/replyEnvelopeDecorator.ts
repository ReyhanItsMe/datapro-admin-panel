import type { FastifyInstance, FastifyReply } from 'fastify'
import { buildErrorBody, normalizeError } from '../errors/errorNormalizer.js'

export interface EnvelopeMeta {
  /** Total baris pada dataset (untuk paginasi). */
  total?: number
  page?: number
  pageSize?: number
  [key: string]: unknown
}

export interface SuccessEnvelope<T> {
  success: true
  data: T
  meta?: EnvelopeMeta
}

declare module 'fastify' {
  interface FastifyReply {
    /** Kirim respons sukses dengan envelope standar `{ success: true, data, meta? }`. */
    ok<T>(data: T, meta?: EnvelopeMeta): FastifyReply
    /** Kirim respons gagal memakai normalizer error terpusat. */
    fail(error: unknown): FastifyReply
  }
}

/**
 * Dekorator respons + hook observability:
 * - `reply.ok(data, meta?)` dan `reply.fail(error)` menyeragamkan envelope JSON.
 * - Setiap respons memperoleh `X-Request-Id` dan `X-Response-Time` (ms).
 */
export function registerReplyEnvelopeDecorator(app: FastifyInstance): void {
  const startedAt = new WeakMap<object, bigint>()

  app.addHook('onRequest', async (request, reply) => {
    startedAt.set(reply, process.hrtime.bigint())
    reply.header('X-Request-Id', request.id)
  })

  app.addHook('onSend', async (_request, reply, payload) => {
    const start = startedAt.get(reply)
    const elapsedMs =
      start === undefined
        ? reply.elapsedTime
        : Number(process.hrtime.bigint() - start) / 1_000_000
    reply.header('X-Response-Time', `${elapsedMs.toFixed(1)}ms`)
    return payload
  })

  app.decorateReply(
    'ok',
    function ok<T>(
      this: FastifyReply,
      data: T,
      meta?: EnvelopeMeta,
    ): FastifyReply {
      const body: SuccessEnvelope<T> = { success: true, data }
      if (meta !== undefined) body.meta = meta
      return this.send(body)
    },
  )

  app.decorateReply(
    'fail',
    function fail(this: FastifyReply, error: unknown): FastifyReply {
      const normalized = normalizeError(error)
      return this.status(normalized.statusCode).send(
        buildErrorBody(normalized, this.request.id),
      )
    },
  )
}
