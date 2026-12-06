# Engine Capabilities — Satu Tabel untuk "Engine Ini Bisa Apa"

**Sejak:** `v0.31.0` · **Modul:** `packages/core/src/engine/` (`@datapro/core`)

## 1. Masalah yang diselesaikan

Sebelum `v0.31.0`, pertanyaan "engine ini bisa apa?" dijawab dengan perbandingan string di
**171 titik** pada dua aplikasi:

| Lokasi | Jumlah | Contoh |
| --- | --- | --- |
| `apps/server` | 98 | `if (profile.engine === 'sqlite') throw new Error('…')` |
| `apps/web` | 73 | `{engine === 'mysql' \|\| engine === 'mariadb' ? <HostScopeInput/> : null}` |
| `apps/web` (form koneksi) | 33 dari 73 | port, host, database, username, SSH, ikon |

Akibatnya: menambah engine baru berarti menyunting puluhan tempat, dan dua aplikasi bisa berbeda
pendapat tentang kemampuan engine yang sama (server menolak, UI tetap menampilkan tombol).

Sekarang keduanya membaca satu tabel yang sama. Setelah rilis ini jumlah perbandingan turun dari
171 → **131** (−40), khususnya di web (73 → 35) karena aturan form koneksi pindah ke paket.

## 2. Matriks kemampuan

| Kemampuan | sqlite | mysql | mariadb | postgresql | mongodb | redis |
| --- | :-: | :-: | :-: | :-: | :-: | :-: |
| `structuredSql` — kueri SQL | ✅ | ✅ | ✅ | ✅ | — | — |
| `tableEditor` — editor tabel terstruktur | ✅ | ✅ | ✅ | ✅ | — | — |
| `schemaDiff` — bandingkan skema | ✅ | ✅ | ✅ | ✅ | — | — |
| `userManagement` — akun level engine | — | ✅ | ✅ | ✅ | ✅ | ✅ |
| `userHostScope` — akun per host | — | ✅ | ✅ | — | — | — |
| `collations` — collation & charset | ✅ | ✅ | ✅ | ✅ | — | — |
| `routinesAndTriggers` — procedure/function/trigger | ✅ | ✅ | ✅ | ✅ | — | — |
| `sessionList` — daftar sesi aktif | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `nativeBackup` — dump via binary | — | ✅ | ✅ | ✅ | ✅ | — |
| `logicalBackup` — dump via adapter | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `jsonDocuments` — kueri dokumen JSON | — | — | — | — | ✅ | — |
| `keyValueCommands` — perintah CLI | — | — | — | — | — | ✅ |
| `multiDatabase` — >1 database/schema | — | ✅ | ✅ | ✅ | ✅ | ✅ |
| `foreignKeys` — metadata FK (ERD) | ✅ | ✅ | ✅ | ✅ | — | — |

Nilai tabel ini **diturunkan dari perilaku kode yang sudah ada**, bukan asumsi. Contoh: SQLite
memang menolak manajemen user (`dbUserService`) dan tidak punya binary dump (`backupService`),
Redis memakai slot DB numerik sehingga pembuatan database dengan nama ditolak
(`schemaExtrasService`), dan `nativeBackup` hanya untuk engine dengan `mysqldump`/`pg_dump`/
`mongodump`.

## 3. API

```ts
import {
  supports, capabilitiesOf, assertCapability,
  capabilityMatrix, enginesSupporting, CAPABILITY_LABELS,
} from '@datapro/core'

supports('sqlite', 'userManagement')        // false
capabilitiesOf('mariadb')                   // EngineCapability[]
enginesSupporting('nativeBackup')           // ['mysql','mariadb','postgresql','mongodb']
assertCapability('sqlite', 'nativeBackup', 'Pesan kustom bila perlu')  // melempar EngineCapabilityError
capabilityMatrix()                          // 6 baris × 14 kolom untuk tabel centang
```

`assertCapability()` melempar `EngineCapabilityError` yang membawa `engine` dan `capability`,
dengan pesan default Indonesia: `Engine "sqlite" tidak mendukung Manajemen user engine.`

Tidak ada engine yang dikenal? Semua fungsi aman: `supports(undefined, …)` → `false`,
`capabilitiesOf('oracle')` → `[]`.

## 4. Nilai form koneksi

`connectionDefaultsFor(engine)` menggantikan rantai `engine === '…'` di `ConnectionsPage.tsx`:

```ts
import { connectionDefaultsFor, applyEngineDefaults } from '@datapro/core'

const d = connectionDefaultsFor('mongodb')
// { host:'127.0.0.1', port:27017, database:'test', username:'',
//   requiresFilePath:false, supportsSsh:true, supportsSsl:true, authMode:'optional' }

applyEngineDefaults('redis', { database: 'produksi' })
// { host:'127.0.0.1', port:6379, database:'0', username:'' }
```

`applyEngineDefaults()` mempertahankan isian manual pengguna, tetapi membuang **placeholder milik
engine sebelumnya** (`main` milik SQLite, `0` milik Redis, string kosong) supaya tidak terbawa ke
engine lain. Port selalu konsisten dengan `ENGINE_DEFAULT_PORTS` di `@datapro/shared` (ada test yang
memastikan keduanya tidak menyimpang).

## 5. Mode editor & dialek SQL

```ts
import { queryMode, sqlDialect, sampleQuery } from '@datapro/core'

queryMode('mongodb')   // 'json'
queryMode('redis')     // 'command'
queryMode('postgresql')// 'sql'
sqlDialect('mariadb')  // 'mariadb'  (dipakai formatter & highlighter)
sqlDialect('redis')    // null
sampleQuery('redis')   // 'KEYS *'
```

Dipakai `QueryEditorPage` (dialek formatter, label sisip tabel cepat, placeholder) dan
`DatabaseSidebar` (template kueri saat klik tabel).

## 6. Pemakaian di server

| Berkas | Sebelum | Sesudah |
| --- | --- | --- |
| `dbUserService.listUsers()` | `if (engine === 'sqlite') { supported:false }` | `if (!supports(engine,'userManagement'))` (pesan SQLite tetap) |
| `dbUserService.createUser/deleteUser` | `throw new Error('SQLite tidak mendukung …')` | `assertCapability(engine,'userManagement', …)` |
| `backupService.create()` mode native | rantai `engine ===` lalu error tiap engine | `assertCapability(engine,'nativeBackup')` → *"Engine sqlite tidak punya binary dump native. Gunakan mode logis."* |
| `monitoringService.getSnapshot()` | memproses semua engine lalu bercabang | engine tanpa `sessionList` dilewati lebih awal |

## 7. Menambah engine baru (checklist)

1. Tambah id di `ENGINE_IDS`/`ENGINE_LABELS`/`ENGINE_DEFAULT_PORTS` (`@datapro/shared`).
2. Tambah entri di `ENGINE_CAPABILITIES` + `CONNECTION_DEFAULTS` (`@datapro/core`).
3. Implementasikan `DatabaseAdapter` dan daftarkan di `ConnectionService` (`AdapterRegistry`).
4. Jalankan `npm test` — test `capabilities.test.ts` gagal bila ada engine yang belum punya entri
   atau memakai nama kemampuan yang tidak dikenal.

## 8. Batas yang disengaja

Tidak semua perbandingan engine bisa dihapus, dan itu wajar:

- **Dialek SQL** (backtick vs kutip ganda, `SERIAL` vs `AUTOINCREMENT`) bukan "kemampuan", tapi
  sintaks — tetap di kode yang menulis SQL (mis. `tableEditorController`).
- **Ikon & label visual** per engine tetap di web.
- **Bentuk query metadata** (mis. `PRAGMA` vs `information_schema`) tetap ditulis eksplisit; yang
  dipindah hanya keputusan *boleh/tidak boleh*, bukan cara melakukannya.
