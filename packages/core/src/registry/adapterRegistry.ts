import type { DatabaseAdapter, DatabaseEngineId } from '@datapro/contracts'

/** Pabrik adapter: dipanggil sekali per engine saat pertama kali diminta. */
export type AdapterFactory = () => DatabaseAdapter

/**
 * Registry adapter engine → instance adapter.
 *
 * Sebelumnya `ConnectionService` menyimpan rantai `if (engine === 'mysql') { … }`
 * untuk enam engine (dan harus diedit setiap kali engine baru ditambah). Dengan
 * registry, penambahan engine cukup satu baris `register()` dan adapter dibuat
 * malas (lazy) lalu di-cache satu instance per engine — sama seperti perilaku
 * sebelumnya, tanpa cabang if/else yang panjang.
 *
 * Paket ini **tidak tahu** adapter konkret mana pun: pendaftaran dilakukan
 * pemanggil (`apps/server`), sehingga `@datapro/core` tidak menarik dependensi
 * driver database.
 */
export class AdapterRegistry {
  private readonly factories = new Map<DatabaseEngineId, AdapterFactory>()
  private readonly instances = new Map<DatabaseEngineId, DatabaseAdapter>()

  constructor(entries?: Iterable<readonly [DatabaseEngineId, AdapterFactory]>) {
    if (entries) {
      for (const [engine, factory] of entries) {
        this.register(engine, factory)
      }
    }
  }

  /** Daftarkan (atau ganti) pabrik adapter untuk sebuah engine. */
  register(engine: DatabaseEngineId, factory: AdapterFactory): this {
    this.factories.set(engine, factory)
    // Buang instance lama supaya pabrik baru benar-benar dipakai.
    this.instances.delete(engine)
    return this
  }

  has(engine: DatabaseEngineId): boolean {
    return this.factories.has(engine)
  }

  /** Engine yang terdaftar, urut sesuai nama engine agar keluaran stabil. */
  listEngines(): DatabaseEngineId[] {
    return Array.from(this.factories.keys()).sort()
  }

  /** Instance adapter untuk engine ini, atau `null` bila engine belum terdaftar. */
  get(engine: DatabaseEngineId): DatabaseAdapter | null {
    const cached = this.instances.get(engine)
    if (cached) return cached

    const factory = this.factories.get(engine)
    if (!factory) return null

    const adapter = factory()
    this.instances.set(engine, adapter)
    return adapter
  }

  /** Buang instance yang sudah dibuat tanpa menghapus pendaftaran pabriknya. */
  reset(engine: DatabaseEngineId): void {
    this.instances.delete(engine)
  }

  /** Buang semua instance adapter (dipakai saat shutdown / uji). */
  resetAll(): void {
    this.instances.clear()
  }
}
