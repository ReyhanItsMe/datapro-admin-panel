import type { QueryResult } from '@datapro/contracts'
import type {
  PluginClientContext,
  PluginHostGlobal,
  PluginMountFunction,
} from '../client/index.js'
import type {
  PluginConnectionSummary,
  PluginContext,
  PluginRouteRequest,
} from '../server/index.js'

/**
 * Alat bantu unit test plugin tanpa menjalankan host, worker, atau iframe.
 * Semua efek samping (log, storage, kueri) direkam supaya bisa di-assert.
 */

export interface MockPluginContextOptions {
  plugin?: Partial<PluginContext['plugin']>
  connections?: PluginConnectionSummary[]
  /** Balikan `db.query`. Default: `{ columns: [], rows: [], rowCount: 0, durationMs: 0 }`. */
  queryResult?: QueryResult | ((sql: string) => QueryResult)
  permissions?: string[]
  initialStorage?: Record<string, unknown>
}

export interface MockPluginContext extends PluginContext {
  /** Log yang tercatat, urut sesuai pemanggilan. */
  logs: Array<{ level: string; message: string }>
  /** Simulasi penyimpanan plugin (in-memory). */
  storageStore: Record<string, unknown>
  /** Kueri yang pernah dijalankan plugin. */
  queries: Array<{ connectionId: string; sql: string; database?: string }>
}

const EMPTY_RESULT: QueryResult = {
  columns: [],
  rows: [],
  rowCount: 0,
  durationMs: 0,
}

export function createMockContext(
  options: MockPluginContextOptions = {},
): MockPluginContext {
  const logs: Array<{ level: string; message: string }> = []
  const storageStore: Record<string, unknown> = { ...options.initialStorage }
  const queries: Array<{
    connectionId: string
    sql: string
    database?: string
  }> = []

  const context: MockPluginContext = {
    plugin: {
      id: 'plugin-test',
      name: 'Plugin Test',
      version: '0.0.0',
      permissions: options.permissions ?? [],
      ...options.plugin,
    },
    logs,
    storageStore,
    queries,
    async log(level, message) {
      logs.push({ level, message })
      return true
    },
    storage: {
      async get(key) {
        return storageStore[key] ?? null
      },
      async set(key, value) {
        storageStore[key] = value
        return true
      },
    },
    db: {
      async listConnections() {
        return options.connections ?? []
      },
      async query(connectionId, sql, database) {
        queries.push({ connectionId, sql, database })
        if (typeof options.queryResult === 'function') {
          return options.queryResult(sql)
        }
        return options.queryResult ?? EMPTY_RESULT
      },
    },
  }

  return context
}

export function createMockRequest(
  overrides: Partial<PluginRouteRequest> = {},
): PluginRouteRequest {
  return {
    method: 'GET',
    path: '/test',
    query: {},
    body: null,
    ...overrides,
  }
}

export interface MockClientHost {
  host: PluginHostGlobal
  context: PluginClientContext
  /** Fungsi mount yang didaftarkan plugin. */
  mountFn: PluginMountFunction | null
  /** `api()` yang dipanggil plugin, urut sesuai pemanggilan. */
  apiCalls: Array<{ path: string; options?: { method?: string; body?: unknown } }>
  toasts: Array<{ title: string; variant?: string }>
  /** Panggil mount dengan root palsu (butuh DOM; gunakan elemen asli). */
  runMount(root: HTMLElement): Promise<void>
}

export function createMockClientHost(options: {
  context?: Partial<PluginClientContext>
  /** Balikan `api()`. Bisa juga berupa fungsi berdasarkan path. */
  responses?: Record<string, unknown> | ((path: string) => unknown)
} = {}): MockClientHost {
  const apiCalls: MockClientHost['apiCalls'] = []
  const toasts: MockClientHost['toasts'] = []
  const context: PluginClientContext = {
    pluginId: 'plugin-test',
    theme: 'light',
    permissions: [],
    ...options.context,
  }

  const mock: MockClientHost = {
    context,
    apiCalls,
    toasts,
    mountFn: null,
    host: {
      getContext: () => context,
      async api<T>(path: string): Promise<T> {
        apiCalls.push({ path })
        if (typeof options.responses === 'function') {
          return options.responses(path) as T
        }
        return (options.responses?.[path] ?? null) as T
      },
      toast(title, variant) {
        toasts.push({ title, variant })
      },
      mount(fn) {
        mock.mountFn = fn
      },
    },
    async runMount(root: HTMLElement) {
      if (!mock.mountFn) throw new Error('Plugin belum mendaftarkan fungsi mount.')
      await mock.mountFn(root)
    },
  }

  return mock
}
