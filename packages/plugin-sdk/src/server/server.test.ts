import { describe, expect, it, vi } from 'vitest'
import { createMockContext, createMockRequest } from '../testing/index.js'
import {
  PluginSdkError,
  defineServerPlugin,
  normalizeRouteKey,
  resolveRouteHandler,
} from './index.js'

describe('defineServerPlugin', () => {
  it('mengembalikan definisi apa adanya untuk route valid', () => {
    const handler = vi.fn()
    const definition = defineServerPlugin({
      permissions: ['metadata:read'],
      routes: { 'GET /summary': handler, 'POST /refresh': handler },
    })

    expect(Object.keys(definition.routes)).toEqual(['GET /summary', 'POST /refresh'])
    expect(definition.permissions).toEqual(['metadata:read'])
  })

  it('menolak kunci route yang salah format', () => {
    expect(() =>
      defineServerPlugin({ routes: { 'get-summary': () => null } }),
    ).toThrow(PluginSdkError)
    expect(() =>
      defineServerPlugin({ routes: { '/summary': () => null } }),
    ).toThrow(/format "GET \/nama-route"/u)
    expect(() =>
      defineServerPlugin({ routes: { 'FETCH /x': () => null } }),
    ).toThrow(PluginSdkError)
  })

  it('menolak handler yang bukan fungsi dan definisi tanpa route', () => {
    expect(() =>
      defineServerPlugin({
        routes: { 'GET /x': 'bukan fungsi' as unknown as () => null },
      }),
    ).toThrow(/harus berupa fungsi/u)
    expect(() => defineServerPlugin({ routes: {} })).toThrow(
      /minimal satu route/u,
    )
  })
})

describe('resolveRouteHandler', () => {
  const handler = (): string => 'ok'

  it('mencari handler berdasarkan route key, lalu handle, lalu fungsi default', () => {
    expect(resolveRouteHandler({ routes: { 'GET /a': handler } }, 'GET /a')).toBe(
      handler,
    )
    expect(resolveRouteHandler({ handle: handler }, 'GET /apa-saja')).toBe(handler)
    expect(resolveRouteHandler(handler, 'GET /a')).toBe(handler)
  })

  it('mengembalikan null bila tidak ada yang cocok', () => {
    expect(resolveRouteHandler({ routes: {} }, 'GET /a')).toBeNull()
    expect(resolveRouteHandler({}, 'GET /a')).toBeNull()
    expect(resolveRouteHandler(null, 'GET /a')).toBeNull()
    expect(resolveRouteHandler('teks', 'GET /a')).toBeNull()
  })
})

describe('normalizeRouteKey', () => {
  it('menyamakan huruf besar/kecil dan menambah slash awal', () => {
    expect(normalizeRouteKey('get', 'summary')).toBe('GET /summary')
    expect(normalizeRouteKey('POST', '/summary')).toBe('POST /summary')
    expect(normalizeRouteKey('', '/x')).toBe('GET /x')
  })
})

describe('integrasi dengan mock context', () => {
  it('handler bisa memakai ctx untuk kueri, storage, dan log', async () => {
    const plugin = defineServerPlugin({
      routes: {
        'GET /summary': async (_req, ctx) => {
          const connections = await ctx.db.listConnections()
          const hits = Number((await ctx.storage.get('hits')) ?? 0) + 1
          await ctx.storage.set('hits', hits)
          await ctx.log('info', `dibaca ${hits}x`)
          const result = await ctx.db.query(connections[0]?.id ?? '', 'SELECT 1')
          return { total: connections.length, hits, rows: result.rowCount }
        },
      },
    })

    const ctx = createMockContext({
      connections: [
        { id: 'c1', name: 'Demo', engine: 'sqlite', database: 'main', status: 'connected' },
      ],
      queryResult: { columns: ['a'], rows: [{ a: 1 }], rowCount: 1, durationMs: 1 },
    })

    const handler = resolveRouteHandler(plugin, 'GET /summary')
    const output = (await handler?.(createMockRequest({ path: '/summary' }), ctx)) as {
      total: number
      hits: number
      rows: number
    }

    expect(output).toEqual({ total: 1, hits: 1, rows: 1 })
    expect(ctx.logs).toEqual([{ level: 'info', message: 'dibaca 1x' }])
    expect(ctx.storageStore.hits).toBe(1)
    expect(ctx.queries).toEqual([
      { connectionId: 'c1', sql: 'SELECT 1', database: undefined },
    ])
  })
})
