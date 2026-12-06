# Adapter MariaDB (`@datapro/adapter-mariadb`)

**Ditambahkan pada:** `v0.26.0` · **Lokasi:** `packages/adapters/mariadb`

## Kenapa adapter terpisah?

MariaDB memakai **protokol wire MySQL** (library `mysql2` tetap dipakai), tetapi dialek dan perilakunya berbeda pada beberapa titik yang berdampak langsung ke aplikasi admin:

| Aspek | MySQL | MariaDB | Dampak |
| --- | --- | --- | --- |
| Tipe `JSON` | Tipe asli (5.7+) | Alias `LONGTEXT` + `CHECK json_valid()` sebelum 10.2.7 | Form editor JSON harus tahu apakah validasi JSON ditegakkan server |
| `INSERT … RETURNING` | Tidak ada | Ada sejak 10.5 | Bisa mengembalikan baris yang baru dibuat tanpa `SELECT` tambahan |
| Tabel temporal | Tidak ada | `WITH SYSTEM VERSIONING` sejak 10.3 | Metadata sistem versi perlu ditampilkan berbeda |
| Skema `sys` | Ada sejak 5.7 | Ada sejak 10.6 | Explorer tidak boleh menampilkan `sys` di 10.5 |
| Atomic DDL | Ada sejak 8.0 | Ada sejak 10.6 | Perubahan struktur kolom bisa gagal setengah jalan di versi lama |
| `DATETIME`/`TIMESTAMP` | Driver bisa menggeser zona waktu | Driver juga, dan `TIMESTAMP` dikonversi memakai zona sesi | Adapter memakai `dateStrings: true` agar nilai tampil apa adanya |

Karena itu `MariaDbAdapter` **membungkus** `MysqlAdapter` (satu implementasi protokol, tanpa duplikasi 600 baris), lalu menambal empat hal:

1. **Opsi koneksi dialek MariaDB** — `buildMariadbConnectionOptions()`: port default `3306`, `charset utf8mb4`, `dateStrings: true`, `timezone: 'Z'`, `multipleStatements: false`.
2. **Pemetaan error** — `mapMariadbError()` menerjemahkan kode `ER_*`/errno (`1045`, `1049`, `1146`, `1062`, `1213`, `1290`, …) dan error jaringan (`ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND`, sertifikat TLS) menjadi pesan Bahasa Indonesia yang bisa ditindaklanjuti. Error asli tetap dilempar sebagai `cause`.
3. **Deteksi versi** — `parseMariadbVersion()` membuang awalan kompatibilitas `5.5.5-` (`5.5.5-10.11.6-MariaDB-0+deb12u1` → `MariaDB 10.11.6`).
4. **Matriks kapabilitas** — `describeMariadbCapabilities()` menghasilkan flag `supportsJsonType`, `supportsCheckConstraints`, `supportsWindowFunctions`, `supportsSystemVersioning`, `supportsReturning`, `hasSysSchema`, `supportsAtomicDdl`.

## Pemakaian di server

`apps/server/src/services/connectionService.ts` memilih adapter berdasarkan engine:

```ts
if (engine === 'mysql') { adapter = new MysqlAdapter({ engine: 'mysql' }) }
if (engine === 'mariadb') { adapter = new MariaDbAdapter() }
```

Setiap `connect()` membaca `SELECT VERSION()` sekali melalui pool, lalu menyimpan versi + kapabilitas per `connectionId`:

```ts
const adapter = connectionService.getAdapter('mariadb') as MariaDbAdapter
await adapter.connect(config)
adapter.getServerVersion(config.id)  // { major: 10, minor: 11, patch: 6, label: 'MariaDB 10.11.6' }
adapter.getCapabilities(config.id)   // { supportsReturning: true, hasSysSchema: true, … }
```

Kapabilitas dihapus saat `disconnect()`. Bila deteksi versi gagal (mis. user tanpa izin `SELECT VERSION()`), koneksi **tetap** dianggap berhasil dan `getCapabilities()` mengembalikan `null` — UI harus memperlakukannya sebagai "tidak diketahui", bukan "tidak didukung".

## API publik

```ts
export {
  MariaDbAdapter,
  buildMariadbConnectionOptions,
  mapMariadbError,
  parseMariadbVersion,
  describeMariadbCapabilities,
  MARIADB_DEFAULT_PORT,      // 3306
  MARIADB_SYSTEM_SCHEMAS,    // information_schema, mysql, performance_schema, sys, …
  type MariadbVersion,
  type MariadbCapabilities,
  type MariaDbAdapterOptions,
}
```

## Pengujian

`packages/adapters/mariadb/src/mariadbAdapter.test.ts` — **16 test** dengan driver mysql2 palsu (tanpa server MariaDB):

- parsing versi (awalan `5.5.5-`, format `10.4.28-MariaDB`, `11.4.2`, versi tak terbaca),
- ambang kapabilitas `10.2.6/10.2.7`, `10.4`, `10.5`, `10.6`, `12.0`,
- opsi koneksi (port, charset, `dateStrings`, TLS),
- pemetaan error (kode, errno, pesan jaringan, fallback),
- siklus `connect → getCapabilities → disconnect`,
- delegasi query ke pool,
- kegagalan `connect` akses ditolak,
- koneksi tetap hidup walau deteksi versi gagal.
