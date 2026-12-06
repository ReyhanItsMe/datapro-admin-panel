/**
 * Kontrak sisi browser plugin (dijalankan di dalam iframe sandbox).
 * `window.DataProPlugin` disuntikkan host; SDK hanya memberi tipenya sehingga
 * plugin tidak perlu menulis `declare const` sendiri.
 */

export type PluginTheme = 'light' | 'dark'
export type PluginToastVariant = 'info' | 'success' | 'error'

export interface PluginClientContext {
  pluginId: string
  theme: PluginTheme
  permissions: readonly string[]
}

export interface PluginApiOptions {
  method?: string
  body?: unknown
}

export interface PluginHostGlobal {
  getContext(): PluginClientContext
  api<T = unknown>(path: string, options?: PluginApiOptions): Promise<T>
  toast(title: string, variant?: PluginToastVariant): void
  mount(fn: PluginMountFunction): void
}

export type PluginMountFunction = (root: HTMLElement) => void | Promise<void>

declare global {
  // `var` wajib di sini: host menyuntikkan `window.DataProPlugin` sebelum
  // bundle plugin dieksekusi, dan hanya `var` yang menyatu dengan global scope.
  var DataProPlugin: PluginHostGlobal | undefined
}

export class PluginClientError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PluginClientError'
  }
}

/**
 * Ambil host global. Melempar galat jelas bila plugin dijalankan di luar
 * sandbox host (mis. dibuka langsung sebagai file HTML).
 */
export function getPluginHost(
  source: PluginHostGlobal | undefined = globalThis.DataProPlugin,
): PluginHostGlobal {
  if (!source || typeof source.mount !== 'function') {
    throw new PluginClientError(
      'DataProPlugin tidak tersedia. Plugin harus dijalankan di dalam host DataPro (iframe sandbox).',
    )
  }
  return source
}

/**
 * Titik masuk plugin client.
 *
 * ```ts
 * defineClientPlugin((root, host) => {
 *   root.textContent = 'Halo dari plugin'
 * })
 * ```
 */
export function defineClientPlugin(
  mountFn: PluginMountFunction,
  host: PluginHostGlobal | undefined = globalThis.DataProPlugin,
): void {
  if (typeof mountFn !== 'function') {
    throw new PluginClientError('defineClientPlugin membutuhkan fungsi mount.')
  }
  getPluginHost(host).mount(mountFn)
}

/** Helper `api()` dengan tipe balikan eksplisit dan pesan galat konsisten. */
export async function callPluginApi<T>(
  host: PluginHostGlobal,
  path: string,
  options?: PluginApiOptions,
): Promise<T> {
  try {
    return await host.api<T>(path, options)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Pemanggilan API plugin gagal.'
    throw new PluginClientError(message)
  }
}

/** Apakah plugin memegang izin tertentu (mis. untuk menyembunyikan tombol). */
export function hasPermission(
  context: PluginClientContext,
  permission: string,
): boolean {
  return context.permissions.includes(permission)
}
