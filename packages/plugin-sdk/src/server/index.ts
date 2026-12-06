import type { QueryResult } from '@datapro/contracts'
import type { PluginPermission } from '../permissions.js'

/**
 * Kontrak sisi server plugin.
 *
 * Tipe di sini **mengikuti** apa yang benar-benar disuntikkan host
 * (`pluginLoaderService` WORKER_SCRIPT). Sebelum SDK ada, setiap plugin
 * mendeklarasikan ulang `interface PluginContext` sendiri sehingga perubahan
 * host tidak pernah terdeteksi compiler.
 */

export type PluginLogLevel = 'info' | 'warn' | 'error'

export interface PluginSelf {
  id: string
  name: string
  version: string
  permissions: readonly string[]
}

export interface PluginStorageApi {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<boolean>
}

export interface PluginConnectionSummary {
  id: string
  name: string
  engine: string
  database: string
  status: string
}

export interface PluginDbApi {
  listConnections(): Promise<PluginConnectionSummary[]>
  query(
    connectionId: string,
    sql: string,
    database?: string,
  ): Promise<QueryResult>
}

export interface PluginContext {
  readonly plugin: PluginSelf
  log(level: PluginLogLevel, message: string): Promise<boolean>
  readonly storage: PluginStorageApi
  readonly db: PluginDbApi
}

export interface PluginRouteRequest {
  method: string
  path: string
  query: Record<string, unknown>
  body: unknown
}

/** Handler satu route plugin. Nilai balik harus bisa di-JSON-kan. */
export type PluginRouteHandler = (
  request: PluginRouteRequest,
  ctx: PluginContext,
) => unknown | Promise<unknown>

/** Kunci route wajib berbentuk `"GET /path"`. */
export type PluginRouteKey = `${'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'} /${string}`

export type PluginServerDefinition = {
  permissions?: readonly PluginPermission[]
  routes: Record<string, PluginRouteHandler>
}

const ROUTE_KEY_PATTERN = /^(GET|POST|PUT|PATCH|DELETE) \/[A-Za-z0-9/_:.-]*$/u

export class PluginSdkError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PluginSdkError'
  }
}

/**
 * Mendefinisikan plugin server dengan validasi bentuk yang gagal cepat.
 *
 * ```ts
 * export default defineServerPlugin({
 *   routes: { 'GET /summary': async (_req, ctx) => ctx.db.listConnections() },
 * })
 * ```
 */
export function defineServerPlugin(
  definition: PluginServerDefinition,
): PluginServerDefinition {
  const entries = Object.entries(definition.routes ?? {})
  if (entries.length === 0) {
    throw new PluginSdkError('Plugin server harus punya minimal satu route.')
  }

  const routes: Record<string, PluginRouteHandler> = {}
  for (const [key, handler] of entries) {
    if (!ROUTE_KEY_PATTERN.test(key)) {
      throw new PluginSdkError(
        `Kunci route "${key}" tidak valid. Gunakan format "GET /nama-route".`,
      )
    }
    if (typeof handler !== 'function') {
      throw new PluginSdkError(`Handler route "${key}" harus berupa fungsi.`)
    }
    routes[key] = handler
  }

  return {
    permissions: definition.permissions ?? [],
    routes,
  }
}

/**
 * Ambil handler dari definisi plugin dengan aturan yang sama seperti host:
 * cocokkan `"METHOD /path"` lebih dulu, lalu `handle`, lalu default export
 * berupa fungsi.
 */
export function resolveRouteHandler(
  exported: unknown,
  routeKey: string,
): PluginRouteHandler | null {
  if (typeof exported === 'function') {
    return exported as PluginRouteHandler
  }
  if (typeof exported !== 'object' || exported === null) return null

  const record = exported as Record<string, unknown>
  const routes = record.routes
  if (typeof routes === 'object' && routes !== null) {
    const handler = (routes as Record<string, unknown>)[routeKey]
    if (typeof handler === 'function') return handler as PluginRouteHandler
  }
  if (typeof record.handle === 'function') {
    return record.handle as PluginRouteHandler
  }
  return null
}

/** Normalisasi route key agar `"get /x"` dan `"GET /x"` dianggap sama. */
export function normalizeRouteKey(method: string, path: string): string {
  const upper = String(method || 'GET').toUpperCase()
  const safePath = path.startsWith('/') ? path : `/${path}`
  return `${upper} ${safePath}`
}
