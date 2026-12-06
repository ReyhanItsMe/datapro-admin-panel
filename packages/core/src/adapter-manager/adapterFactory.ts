import type { DatabaseAdapter, DatabaseEngineId } from '@datapro/contracts'
import type { AdapterFactory } from '../registry/adapterRegistry.js'

/** Deskripsi satu engine yang didukung: id + pabrik adapter-nya. */
export interface AdapterEntry {
  engine: DatabaseEngineId
  create: AdapterFactory
}

/**
 * Bantu menyusun daftar pendaftaran adapter secara deklaratif:
 *
 * ```ts
 * const registry = new AdapterRegistry(
 *   adapterEntries([
 *     { engine: 'sqlite', create: () => new SqliteAdapter({ baseDir }) },
 *     { engine: 'mysql', create: () => new MysqlAdapter({ engine: 'mysql' }) },
 *   ]),
 * )
 * ```
 */
export function adapterEntries(
  entries: readonly AdapterEntry[],
): Array<readonly [DatabaseEngineId, AdapterFactory]> {
  return entries.map((entry) => [entry.engine, entry.create] as const)
}

/**
 * Bungkus sebuah adapter sebagai pabrik yang membuat instance baru setiap
 * dipanggil. Berguna untuk engine yang butuh instance terpisah per registry.
 */
export function singletonFactory<T extends DatabaseAdapter>(
  factory: () => T,
): AdapterFactory {
  let instance: T | null = null
  return () => {
    if (!instance) instance = factory()
    return instance
  }
}
