import { describe, expect, it, vi } from 'vitest'
import { createMockClientHost } from '../testing/index.js'
import {
  PluginClientError,
  callPluginApi,
  defineClientPlugin,
  getPluginHost,
  hasPermission,
} from './index.js'

describe('getPluginHost', () => {
  it('melempar galat jelas bila host tidak tersedia', () => {
    expect(() => getPluginHost(undefined)).toThrow(PluginClientError)
    expect(() => getPluginHost(undefined)).toThrow(/harus dijalankan di dalam host/u)
    expect(() =>
      getPluginHost({} as unknown as Parameters<typeof getPluginHost>[0]),
    ).toThrow(PluginClientError)
  })
})

describe('defineClientPlugin', () => {
  it('mendaftarkan fungsi mount ke host', () => {
    const mock = createMockClientHost()
    const mountFn = vi.fn()

    defineClientPlugin(mountFn, mock.host)

    expect(mock.mountFn).toBe(mountFn)
  })

  it('menolak argumen yang bukan fungsi', () => {
    const mock = createMockClientHost()
    expect(() =>
      defineClientPlugin('bukan fungsi' as unknown as () => void, mock.host),
    ).toThrow(/membutuhkan fungsi mount/u)
  })
})

describe('callPluginApi', () => {
  it('meneruskan path & opsi ke host', async () => {
    const mock = createMockClientHost({ responses: { '/summary': { total: 2 } } })
    const data = await callPluginApi<{ total: number }>(mock.host, '/summary')
    expect(data.total).toBe(2)
    expect(mock.apiCalls).toEqual([{ path: '/summary' }])
  })

  it('membungkus galat host menjadi PluginClientError', async () => {
    const host = {
      ...createMockClientHost().host,
      api: () => Promise.reject(new Error('Permission "metadata:read" diperlukan.')),
    }
    await expect(callPluginApi(host, '/summary')).rejects.toThrow(PluginClientError)
    await expect(callPluginApi(host, '/summary')).rejects.toThrow(
      /metadata:read/u,
    )
  })

  it('memberi pesan default untuk galat non-Error', async () => {
    const host = {
      ...createMockClientHost().host,
      api: () => Promise.reject('gagal'),
    }
    await expect(callPluginApi(host, '/x')).rejects.toThrow(/API plugin gagal/u)
  })
})

describe('hasPermission', () => {
  it('mengecek izin pada konteks client', () => {
    const context = {
      pluginId: 'p',
      theme: 'dark' as const,
      permissions: ['ui:panel'],
    }
    expect(hasPermission(context, 'ui:panel')).toBe(true)
    expect(hasPermission(context, 'query:execute')).toBe(false)
  })
})
