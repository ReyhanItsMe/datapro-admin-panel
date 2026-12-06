import { describe, expect, it } from 'vitest'
import {
  createMockClientHost,
  createMockContext,
  createMockRequest,
} from './index.js'

describe('createMockContext', () => {
  it('merekam log, storage, dan kueri', async () => {
    const ctx = createMockContext({ initialStorage: { hits: 5 } })

    expect(await ctx.storage.get('hits')).toBe(5)
    expect(await ctx.storage.get('kosong')).toBeNull()
    await ctx.storage.set('baru', { a: 1 })
    await ctx.log('warn', 'peringatan')
    await ctx.log('error', 'galat')
    const result = await ctx.db.query('c1', 'SELECT 1', 'main')

    expect(ctx.storageStore.baru).toEqual({ a: 1 })
    expect(ctx.logs).toEqual([
      { level: 'warn', message: 'peringatan' },
      { level: 'error', message: 'galat' },
    ])
    expect(ctx.queries).toEqual([
      { connectionId: 'c1', sql: 'SELECT 1', database: 'main' },
    ])
    expect(result.rowCount).toBe(0)
  })

  it('mendukung queryResult berupa fungsi dan daftar koneksi kustom', async () => {
    const ctx = createMockContext({
      connections: [
        { id: 'c9', name: 'Demo', engine: 'sqlite', database: 'main', status: 'connected' },
      ],
      queryResult: (sql) => ({
        columns: ['sql'],
        rows: [{ sql }],
        rowCount: 1,
        durationMs: 2,
      }),
      plugin: { id: 'p-uji' },
    })

    const connections = await ctx.db.listConnections()
    const result = await ctx.db.query('c9', 'SELECT 42')

    expect(connections).toHaveLength(1)
    expect(result.rows[0]).toEqual({ sql: 'SELECT 42' })
    expect(ctx.plugin.id).toBe('p-uji')
    expect(ctx.plugin.permissions).toEqual([])
  })
})

describe('createMockRequest', () => {
  it('memberi nilai default GET /test', () => {
    expect(createMockRequest()).toEqual({
      method: 'GET',
      path: '/test',
      query: {},
      body: null,
    })
    expect(createMockRequest({ method: 'POST', body: { a: 1 } })).toMatchObject({
      method: 'POST',
      body: { a: 1 },
    })
  })
})

describe('createMockClientHost', () => {
  it('merekam api & toast, serta bisa menjalankan mount', async () => {
    const mock = createMockClientHost({
      context: { theme: 'dark', permissions: ['ui:panel'] },
      responses: (path) => ({ path, ok: true }),
    })

    mock.host.mount((root) => {
      root.textContent = 'halo'
    })
    const fakeRoot = { textContent: '' } as unknown as HTMLElement
    await mock.runMount(fakeRoot)

    const data = await mock.host.api<{ ok: boolean }>('/summary')
    mock.host.toast('Selesai', 'success')

    expect(fakeRoot.textContent).toBe('halo')
    expect(data).toEqual({ path: '/summary', ok: true })
    expect(mock.apiCalls).toEqual([{ path: '/summary' }])
    expect(mock.toasts).toEqual([{ title: 'Selesai', variant: 'success' }])
    expect(mock.context.theme).toBe('dark')
  })

  it('melempar galat bila mount dipanggil sebelum didaftarkan', async () => {
    const mock = createMockClientHost()
    await expect(
      mock.runMount({} as unknown as HTMLElement),
    ).rejects.toThrow(/belum mendaftarkan/u)
  })
})
