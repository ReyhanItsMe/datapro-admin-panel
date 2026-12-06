# Query Engine — Batas Waktu & Pembatalan Kueri

**Sejak:** `v0.32.0` · **Modul:** `packages/core/src/query-engine/` (`@datapro/core`)

## 1. Masalah yang diselesaikan

`apps/server/src/services/queryCancellationService.ts` (114 LOC) mencampur tiga hal sekaligus:

1. **registri** kueri aktif (`Map<queryId, entry>`),
2. **kebijakan** batas waktu (literal `1000`–`300_000` ms tersebar di skema zod, bawaan tidak jelas),
3. **SQL spesifik engine** untuk membatalkan kueri di server database.

Akibatnya tidak ada satu pun bagian yang bisa diuji tanpa membangun Fastify + koneksi database, dan
pesan galat ditulis ulang di dua pemanggil (`routes/connections.ts` dan `controllers/savedQueryController.ts`).

Sekarang: (1) dan (2) pindah ke `@datapro/core` dengan 11 unit test; (3) tetap di server karena
butuh adapter — dan dijaga oleh kemampuan engine `serverSideCancel`.

## 2. API

```ts
import {
  QueryEngine, QueryTimeoutError, QueryCancelledError,
  QUERY_TIMEOUT_MIN_MS, QUERY_TIMEOUT_MAX_MS, QUERY_TIMEOUT_DEFAULT_MS,
} from '@datapro/core'

const queryEngine = new QueryEngine()   // opsi: now, defaultTimeoutMs, minTimeoutMs, maxTimeoutMs

await queryEngine.run({
  queryId: 'q-123', connectionId: 'conn-1', timeoutMs: 15_000,
  runner: () => adapter.executeQuery('conn-1', 'SELECT 1'),
})
```

| Metode | Kegunaan |
| --- | --- |
| `run({ queryId, connectionId, timeoutMs, runner })` | daftarkan → jalankan → lepas (selalu lepas, juga saat galat) |
| `cancel(queryId, connectionId?, message?)` | → `{ cancelled, reason }`; `reason`: `dibatalkan` / `tidak-ditemukan` / `koneksi-lain` |
| `clear(message?)` | batalkan semua kueri aktif, mengembalikan jumlahnya |
| `active(connectionId?)` / `activeCount(connectionId?)` | snapshot `{ queryId, connectionId, startedAt, timeoutMs }` |
| `resolveTimeout(ms?)` | `undefined`/`null`/`0` → 30 dtk; dijepit ke 1 dtk–300 dtk; dibulatkan ke bawah |

Galat yang dilempar:

| Galat | `code` | Pesan |
| --- | --- | --- |
| `QueryTimeoutError` | `QUERY_TIMEOUT` | `Eksekusi query melewati batas waktu (15 detik).` |
| `QueryCancelledError` | `QUERY_CANCELLED` | `Eksekusi query dibatalkan oleh pengguna.` (bisa diganti, mis. saat shutdown) |

Penting: **galat dan nilai dari `runner` diteruskan apa adanya** (tidak dibungkus), sehingga
penanganan galat di route tidak berubah dan `QUERY_ERROR` tetap membawa pesan asli engine.

## 3. Perilaku yang dipertahankan

- `queryId` ganda **menimpa** entri lama. Klien yang mengulang permintaan dengan id sama tidak
  dianggap galat, dan entri selalu dilepas di blok `finally`.
- Pembatalan dengan `connectionId` yang berbeda **ditolak** (`koneksi-lain`) — mencegah kueri milik
  koneksi A dibatalkan lewat permintaan untuk koneksi B.
- Pembatalan sisi server tetap *best-effort*: promise klien sudah ditolak lebih dulu, kegagalan
  `KILL` tidak pernah menggagalkan respons.

## 4. Yang tetap di server

`queryCancellationService` kini 78 LOC dan hanya berisi:

```ts
const outcome = queryEngine.cancel(queryId, connectionId)
if (!outcome.cancelled) return { cancelled: false, message: 'Query sudah selesai atau tidak ditemukan.' }

const { adapter, record } = connectionService.getConnectedAdapter(config, connectionId)
if (!supports(record.engine, 'serverSideCancel')) return ok()      // sqlite/mongodb/redis: selesai
if (record.engine === 'postgresql') await adapter.executeQuery(connId, 'SELECT pg_cancel_backend(…)')
else { /* SHOW PROCESSLIST → KILL QUERY */ }
```

Kemampuan `serverSideCancel` (mysql, mariadb, postgresql) menggantikan rantai `engine === '…'`
sebelumnya: untuk SQLite/MongoDB/Redis, pembatalan berhenti di sisi klien saja.

`apps/server/src/routes/connections.ts` juga memakai `QUERY_TIMEOUT_MIN_MS` / `QUERY_TIMEOUT_MAX_MS`
di skema zod, jadi tidak ada lagi literal `1000`/`300_000`.

## 5. Batas: timeout di driver sinkron (SQLite)

Ditemukan saat uji nyata: kueri SQLite 13 detik dengan `timeoutMs: 1000` **tetap sukses**. Penyebabnya
bukan `QueryEngine`, tapi `sql.js` (SQLite versi WASM) yang **sinkron**: selama kueri berjalan, event
loop terblokir sehingga callback `setTimeout` tidak pernah dieksekusi, dan `Promise.race` akhirnya
dimenangkan oleh hasil kueri.

Karena itu `QueryEngine` memakai dua lapis penjagaan:

| Lapis | Cara kerja | Menangkap |
| --- | --- | --- |
| 1. Timer (`Promise.race`) | timer menolak promise saat tenggat lewat | driver **asinkron** (mysql/mariadb/postgres/mongodb/redis — I/O jaringan melepas event loop) |
| 2. `enforceDeadline` (bawaan `true`) | setelah runner selesai, `now() - startedAt > timeoutMs` → `QueryTimeoutError` | driver **sinkron** (SQLite) |

Hasil uji ulang setelah lapis 2 ada:

```text
--- timeout 1 dtk pada kueri 13 dtk (sqlite sinkron) ---
{"success":false,"code":"QUERY_ERROR","message":"Eksekusi query melewati batas waktu (1 detik)."}
--- kueri cepat dengan timeout 5 dtk ---
{"success":true,"data":{"columns":["n"],"rows":[{"n":3}],...}}
```

Yang **tidak** dilakukan `QueryEngine`: menghentikan komputasi di dalam engine database. Untuk SQLite,
kueri tetap selesai di sisi database (±13 dtk) dan server memblokir selama itu; yang berubah adalah
hasilnya tidak dikembalikan sebagai sukses. `QueryTimeoutError.elapsedMs` mencatat durasi sebenarnya.
Bila suatu saat dibutuhkan pemutusan sungguhan untuk SQLite, jalur yang benar adalah worker thread atau
`SQLITE_INTERRUPT` di adapter — bukan di paket core.

## 6. Integrasi dengan lifecycle

`bootstrap/app.ts` mendaftarkan langkah stop `active-queries` **sebelum** `database-connections`:

```ts
lifecycle.onStop('active-queries', () => queryCancellationService.engine.clear())
lifecycle.onStop('database-connections', () => connectionService.disconnectAll(config))
```

Artinya kueri yang masih berjalan dihentikan lebih dulu (LIFO), baru koneksinya diputus — bukan
sebaliknya, yang akan meninggalkan promise menggantung di atas handle yang sudah tertutup.

## 7. Test

`packages/core/src/query-engine/queryEngine.test.ts` — **13 test**: penjepitan timeout, penerusan nilai
runner, entri dilepas setelah selesai, snapshot `active()`, timeout asinkron → `QueryTimeoutError`,
tenggat untuk driver sinkron (`elapsedMs`), `enforceDeadline: false`, galat runner tidak dibungkus,
pembatalan normal, penolakan lintas koneksi, pesan kustom, `clear()`, dan `queryId` ganda.
