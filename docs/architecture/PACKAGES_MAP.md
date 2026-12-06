# Peta Paket `packages/` — Yang Sudah Terisi & Yang Masih Kosong

**Diperbarui:** `v1.0.0`

Repositori ini memakai npm workspaces dengan 6 paket inti + 6 paket adapter. Sebagian besar
logika aplikasi dulu hanya hidup di dalam `apps/server`. Dokumen ini mencatat **peta kondisinya**,
supaya jelas mana yang sudah jadi kode nyata, mana yang masih placeholder, dan mana yang sebaiknya
memang tidak diisi.

## 1. Status paket

| Paket | Folder terisi | Isi nyata? | Dipakai siapa |
| --- | --- | --- | --- |
| `@datapro/contracts` | — (`src/index.ts`) | ✅ tipe kontrak adapter | seluruh adapter + server + web |
| `@datapro/security` | 7 folder | ✅ vault, auth, csrf, rate-limit | server |
| `@datapro/core` | `registry/`, `adapter-manager/`, `engine/`, `lifecycle/`, `query-engine/` | ✅ `registry`/`adapter-manager` sejak `v0.28.0`, `engine`+`lifecycle` **baru `v0.31.0`** | `connectionService`, `dbUserService`, `backupService`, `monitoringService`, `bootstrap/app.ts`, web (Connections/Users/QueryEditor/Sidebar) |
| `@datapro/import-export` | `formats/`, `parsers/` | ✅ sejak `v0.28.0` | route `/api/v1/export` & `/api/v1/import/*` |
| `@datapro/shared` | `constants/`, `schemas/`, `utilities/` | ✅ sejak `v0.29.0` | server (`sqlIdentifier`, controller row) + web (Dashboard, Monitoring, Backup) |
| `@datapro/backup` | `backup-engine/`, `restore-engine/`, `schedulers/` | ✅ sejak `v0.29.0` | `backupService` |
| `@datapro/monitoring` | `activity/`, `metrics/`, `performance/` | ✅ sejak `v0.29.0` | `monitoringService` |
| `@datapro/plugin-sdk` | `server/`, `client/`, `testing/` + `manifest.ts`, `permissions.ts` | ✅ **baru `v0.30.0`** | `plugins/*/*/server.ts`, `plugins/*/*/client.ts`, `routes/plugins.ts` |
| `@datapro/ui` | `themes/`, `icons/`, `primitives/` | ✅ **sebagian baru `v0.30.0`** (`components/` masih kosong) | plugin client bundles + `SandboxedPluginHost` |
| `packages/adapters/*` | 6 adapter | ✅ sqlite/mysql/mariadb/postgresql/mongodb/redis | `connectionService` |

## 2. Yang baru diisi di `v0.29.0`

### `@datapro/shared` — konstanta, utilitas format, skema

Duplikasi yang dihapus (bukan dipindah, tapi **dihapus dari tiga tempat**):

| Simbol | Dulu ada di | Sekarang |
| --- | --- | --- |
| `formatBytes` | `features/backup-manager/backupFormatters.ts` + `pages/dashboard/DashboardPage.tsx` | 1 implementasi di paket |
| `formatUptime` | `pages/dashboard/DashboardPage.tsx` + `pages/monitoring/MonitoringPage.tsx` | 1 implementasi di paket |
| `SQL_ENGINES` | `utils/sqlIdentifier.ts` | `constants/engines.ts` (server me-re-export) |
| `pageSize` 50/500 | literal di skema zod controller | `DEFAULT_PAGE_SIZE` / `MAX_PAGE_SIZE` |

Isi paket:

- `constants/engines.ts` — `ENGINE_IDS`, `ENGINE_LABELS`, `ENGINE_DEFAULT_PORTS`, `SQL_ENGINES`,
  `NOSQL_ENGINES`, `isSqlEngine()`, `isNoSqlEngine()`, `engineLabel()`.
- `constants/pagination.ts` — `DEFAULT_PAGE_SIZE` (50), `MAX_PAGE_SIZE` (500),
  `PAGE_SIZE_OPTIONS`, `EXPORT_ROW_LIMIT`, `clampPage()`, `clampPageSize()`, `pageOffset()`.
- `utilities/format.ts` — `formatBytes`, `formatUptime`, `formatPercent`, `formatCompactNumber`,
  `formatDateTimeId`.
- `schemas/pagination.ts` — `paginationQuerySchema` (zod, `z.coerce` untuk query string).
- `src/types/` tetap kosong dengan `.gitkeep`: belum ada tipe yang benar-benar dipakai bersama
  tanpa bercampur dengan `@datapro/contracts` (DTO adapter) atau tipe lokal UI.

Catatan kompatibilitas: `formatBytes` versi lama Dashboard mengembalikan `0 B` untuk nilai ≤ 0,
versi paket mengembalikan `—` hanya untuk nilai negatif/tidak valid dan `0 B` untuk nol. Untuk
telemetri (selalu ≥ 0) hasilnya identik.

### `@datapro/backup` — engine, restore, penjadwalan

`backupService.ts` (688 baris) masih memegang filesystem, `execFile` (`mysqldump`/`pg_dump`/
`mongodump`), dan pemanggilan adapter — itu memang tugasnya. Yang dipindah adalah bagian yang
**bisa diuji tanpa I/O**:

- `backup-engine/checksum.ts` — `sha256Hex()` + `verifyChecksum()` (mengembalikan `actual`/`expected`
  untuk diagnostik, bukan hanya boolean).
- `backup-engine/manifest.ts` — `parseManifest()` (toleran: entri cacat dibuang, JSON rusak → `[]`),
  `serializeManifest()`, `upsertManifestEntry()`, `removeManifestEntry()`, `findManifestEntry()`,
  `summarizeManifest()` (jumlah, total byte, terbaru/terlama, jumlah belum terverifikasi).
- `restore-engine/preflight.ts` — `runRestorePreflight()`: tolak bila koneksi belum terhubung
  (`NOT_CONNECTED`) atau checksum tidak cocok (`CHECKSUM_MISMATCH`) dengan pesan yang sama seperti
  sebelumnya, sebelum satu perintah restore pun dijalankan.
- `schedulers/schedule.ts` — `INTERVAL_MS`, `computeNextRun()`, `isScheduleDue()`, `retryDelayMs()`
  (5 menit saat koneksi mati), `describeInterval()`.

Efek di service: `INTERVAL_MS` lokal, `sha256Hex` lokal, parsing manifest manual, dan blok
`if (actualHash !== record.checksumSha256) throw …` dihapus; semuanya memanggil paket.

### `@datapro/monitoring` — metrik, aktivitas, performa

- `metrics/cpuSampler.ts` — `computeCpuSample()` murni (gabungan **max** dari CPU sistem, CPU proses,
  dan load average, dijepit 0–100 satu desimal) + kelas `CpuSampler` dengan dependensi di-inject
  (`os.cpus`, `process.cpuUsage`, `os.loadavg`, `Date.now`). Service hanya menyediakan
  `cpuSampleDeps`.
- `metrics/memory.ts` — `toMegabytes()`, `memoryPercent()`, `memoryPressure()`
  (`normal` < 70% ≤ `warn` < 90% ≤ `critical`).
- `activity/logBuffer.ts` — `ActivityLogBuffer`: ring buffer 100 entri, id `log-<ts>-<rand>`,
  `countByLevel()`. Menggantikan `this.logs.unshift(...)` + `length = 100` manual.
- `performance/rollingStats.ts` — `mean`, `maxValue`, `percentile` (interpolasi linear),
  `summarizeSeries`, `RollingWindow`.

Konsekuensi yang terlihat di API: `GET /api/v1/monitoring` kini punya field tambahan

```json
"performance": { "samples": 30, "cpuAveragePercent": 57.5, "cpuPeakPercent": 62.5, "cpuP95Percent": 62 }
```

yang dihitung dari 30 sampel CPU terakhir (jendela bergulir di memori).

Perbaikan perilaku kecil: load average non-finite (mis. `NaN` di sebagian platform) sekarang
**diabaikan** alih-alih membuat `cpuPercent` jatuh ke 0 atau melonjak ke 100.

### Unit test

| Paket | File test | Test |
| --- | --- | --- |
| `@datapro/shared` | 3 | 16 |
| `@datapro/backup` | 3 | 20 |
| `@datapro/monitoring` | 3 | 20 |

Total repo: **43 file / 248 test**.

## 3. Yang baru diisi di `v0.32.0`

### `@datapro/core` → `query-engine/` — batas waktu & pembatalan kueri

`QueryEngine` memindahkan registri kueri aktif dari
`apps/server/src/services/queryCancellationService.ts` (114 → 78 LOC):

- `run({ queryId, connectionId, timeoutMs, runner })` — mendaftarkan kueri, menjalankan timeout,
  meneruskan nilai **dan galat** runner apa adanya.
- `cancel(queryId, connectionId?)` → `CancelOutcome` (`dibatalkan` / `tidak-ditemukan` /
  `koneksi-lain`) sehingga pembatalan lintas koneksi ditolak.
- `active()` / `activeCount()` — snapshot untuk pemantauan.
- `clear()` — menghentikan semua kueri aktif (dipanggil dari lifecycle saat shutdown).
- `resolveTimeout()` — menjepit ke `QUERY_TIMEOUT_MIN_MS` (1 dtk) / `MAX` (300 dtk), bawaan 30 dtk.
- `QueryTimeoutError` (`QUERY_TIMEOUT`) dan `QueryCancelledError` (`QUERY_CANCELLED`) dengan pesan
  Indonesia yang identik dengan sebelumnya, jadi kontrak API tidak berubah.
- **11 unit test** tanpa Fastify, database, atau timer nyata yang panjang.

Tambahan kemampuan engine `serverSideCancel` (mysql, mariadb, postgresql) dipakai untuk menjaga
`KILL QUERY` / `pg_cancel_backend()` — satu lagi perbandingan engine yang hilang dari service.
Skema zod route kini membaca `QUERY_TIMEOUT_MIN_MS`/`MAX` dari paket (tidak ada lagi literal
`1000`/`300_000`), dan `lifecycle.onStop('active-queries')` membatalkan kueri **sebelum** koneksi
database diputus.

## 4. Yang baru diisi di `v0.31.0`

### `@datapro/core` → `engine/` — matriks kemampuan

Satu tabel `ENGINE_CAPABILITIES` (6 engine × 14 kemampuan) plus:

- `supports(engine, capability)`, `capabilitiesOf()`, `assertCapability()` (+ `EngineCapabilityError`),
  `capabilityMatrix()`, `enginesSupporting()`, `CAPABILITY_LABELS`.
- `connectionDefaultsFor()` + `applyEngineDefaults()` — port/host/database/username/SSH/SSL per engine,
  menggantikan rantai `engine === '…'` di form koneksi.
- `sqlDialect()`, `queryMode()`, `sampleQuery()`, `engineIdsForMode()` — dialek formatter dan mode
  editor (`sql`/`json`/`command`).

Dampak terukur: perbandingan `engine === '…'` turun **171 → 131** (−40), web 73 → 35.

Konsumen: `dbUserService` (manajemen user), `backupService` (mode native), `monitoringService`
(daftar sesi), serta `ConnectionsPage`, `UsersPage`, `QueryEditorPage`, `DatabaseSidebar`.

### `@datapro/core` → `lifecycle/` — start/stop berurutan

`LifecycleManager`: `onStart`/`onStop` (unik per nama, bisa di-`unsubscribe`), eksekusi **LIFO**,
timeout per langkah, isolasi kegagalan, idempoten, `state` + `LifecycleReport`.

Perubahan host:

| Berkas | Perubahan |
| --- | --- |
| `bootstrap/app.ts` | scheduler backup, tunnel SSH, dan pemutusan koneksi DB didaftarkan ke lifecycle; `onClose` menjalankan `lifecycle.stop()` |
| `index.ts` | handler `SIGINT`/`SIGTERM` (+ jeda paksa 10 dtk, sinyal kedua diabaikan) — **sebelumnya tidak ada sama sekali** |
| `sshTunnelService` | tambah `closeAll()` |
| `connectionService` | tambah `disconnectAll(config)` |

Dokumentasi: `docs/architecture/ENGINE_CAPABILITIES.md` dan `docs/architecture/LIFECYCLE.md`.

### Sisa folder `packages/core/src/` → **selesai di `v0.32.0`**

Tidak ada lagi folder kosong. Setiap folder sekarang berisi kode yang dipakai:

| Folder | Status | Konsumen |
| --- | --- | --- |
| `registry/` | ✅ terisi (`v0.28.0`) | `ConnectionService` (`AdapterRegistry`) |
| `adapter-manager/` | ✅ terisi (`v0.28.0`) | `ConnectionService` (`adapterFactory`) |
| `engine/` | ✅ terisi (`v0.31.0`) | server (`dbUserService`, `backupService`, `monitoringService`, `queryCancellationService`) + web (Connections, Users, QueryEditor, Sidebar) |
| `lifecycle/` | ✅ terisi (`v0.31.0`) | `bootstrap/app.ts`, `index.ts` (SIGINT/SIGTERM) |
| `query-engine/` | ✅ terisi (`v0.32.0`) | `queryCancellationService`, route `/query` & `/query/cancel` |

Lima folder kosong yang dulu ada **dihapus** di `v0.32.0` beserta `.gitkeep`-nya, karena
folder kosong tanpa kode hanya menimbulkan kesan arsitektur yang belum jadi:

| Folder yang dihapus | Alasan |
| --- | --- |
| `permission-engine/` | aplikasi admin single-user; otorisasi sudah selesai di `@datapro/security` |
| `plugin-engine/` | mesin plugin sudah berjalan di `pluginLoaderService`; kontraknya di `@datapro/plugin-sdk` |
| `event-system/` | belum ada konsumen event; `LifecycleManager` + hook Fastify sudah cukup |
| `connection-manager/` | refaktor ~578 LOC (kredensial, status, health-check) — dibuat **saat** dikerjakan, bukan sebelumnya |
| `metadata-engine/` | 20 cabang DDL/`information_schema` per engine; dibuat saat benar-benar dipecah |

Bila salah satu dibutuhkan kelak, folder dibuat bersamaan dengan kode dan test-nya — bukan
disiapkan lebih dulu sebagai `.gitkeep`.

## 5. Yang baru diisi di `v0.30.0`

### `@datapro/plugin-sdk` — kontrak plugin bertipe

Runtime plugin (worker + `vm`, iframe sandbox, RPC ber-izin) **tidak berubah**. Yang ditambahkan:

- `permissions.ts` — `PERMISSIONS` (10 izin, enum tertutup), `can()`, `describePermission()`,
  `unknownPermissions()`.
- `manifest.ts` — `pluginManifestSchema` + `parsePluginManifest()` dengan pesan Indonesia; izin salah
  ketik kini **ditolak 400** saat registrasi (dulu lolos sebagai plugin "hidup tapi buta").
- `server/` — `defineServerPlugin()` (validasi bentuk route), `resolveRouteHandler()`,
  `normalizeRouteKey()`, tipe `PluginContext` yang **sama** dengan yang disuntikkan host.
- `client/` — `defineClientPlugin()`, `getPluginHost()` (galat jelas di luar host), `callPluginApi()`,
  `hasPermission()`; tidak ada lagi `declare const DataProPlugin` per plugin.
- `testing/` — `createMockContext()`, `createMockRequest()`, `createMockClientHost()` untuk unit test
  plugin tanpa worker/iframe.

Perubahan host yang menyertainya:

| Berkas | Perubahan |
| --- | --- |
| `routes/plugins.ts` | registrasi memakai `parsePluginManifest()`; balasan 400 menyertakan `issues[]` |
| `pluginLoaderService.ts` | `handleHostRpc` memakai konstanta `PERMISSIONS.*`; import `@datapro/plugin-sdk` & `@datapro/ui` diizinkan tapi tetap di-bundle; batas kontainmen diperluas ke folder paket workspace (bukan hanya folder plugin) |
| `plugins/official/erd-pro-exporter` | migrasi ke `defineServerPlugin` + primitif UI (tak ada lagi `document.createElement` manual) |
| `plugins/community/hello-db-stats` | migrasi yang sama; route `POST /reset` baru |
| `plugins/tsconfig.json` + `typecheck:plugins` | semua `plugins/**/*.ts` kini ikut typecheck |

### `@datapro/ui` — token, ikon, primitif

- `themes/` — `themeTokens` (terang & gelap), `themeCssVariables()`, `themeCssBlock()`, `applyTheme()`,
  peta `CSS_VARIABLE_BY_TOKEN` (`--dp-color-*`, `--dp-radius-*`, `--dp-space-*`).
- `icons/` — SVG inline sebagai **string** (bukan komponen React) agar aman di iframe dengan CSP
  `default-src 'none'` dan tanpa jaringan.
- `primitives/` — `createButton`, `createBadge`, `createCard`, `createTable`, `createCodeBlock`,
  `createText`, `createIcon`, `createUiContext`. Semua gaya dari token, jadi tema terang/gelap
  otomatis ikut.
- Konsumen: **dua** — plugin client bundle (iframe) dan aplikasi web
  (`SandboxedPluginHost` memakai `themeCssVariables()` untuk chrome iframe).

## 6. Soal `@datapro/ui` — apa yang sengaja **tidak** dipindah

Sejak `v0.30.0` paket ini **tidak lagi kosong**: token, ikon, dan primitif sudah pindah. Yang masih
tinggal di `apps/web/src/components` adalah komponen aplikasi (React) yang menempel ke store.
Alasan pemisahan itu tetap sama:

1. **Kopling ke store & router.** Banyak komponen di `apps/web/src/components` membaca
   `useConnectionStore`, `useThemeStore`, `useSidebarStore`, atau `Link` dari TanStack Router.
   Selama komponen itu masih memakai hook aplikasi, memindahkannya ke paket hanya memindahkan
   `import` — paket jadi harus bergantung pada store web, arah dependensinya jadi terbalik.
2. **Yang layak diekstrak hanyalah primitif.** Yang benar-benar bisa mandiri: `Button`, `Input`,
   `Badge`, `Dialog`, `Tooltip`, `Table` dasar — tanpa store, tanpa router, hanya props.
   Itu berarti menulis ulang `CustomModal`, `DataGrid` wrapper, dan `FeatureSidebar` menjadi versi
   *presentational* + *container* di app. Untuk `DataGrid` ini mahal karena sudah terikat
   TanStack Table + preferensi kolom yang disimpan per pengguna.
3. **Nilai vs biaya.** Rilis ini lebih untung dari tiga paket tanpa dependensi UI (mudah diuji,
   langsung menghapus duplikasi nyata). `@datapro/ui` tidak menghapus duplikasi apa pun hari ini —
   web adalah satu-satunya konsumen. Ia baru bernilai kalau ada konsumen kedua (mis. desktop
   wrapper Tauri/Electron yang masih terbuka di PRD, atau paket `@datapro/plugin-sdk` untuk plugin
   pihak ketiga).

Status terbaru: `icons/`, `themes/`, dan `primitives/` **sudah** diisi dan dipakai bersama oleh
plugin & web. `packages/ui/src/components/` sengaja tetap kosong — itulah bagian yang menempel ke
zustand/TanStack Router, dan memindahkannya hanya akan membalik arah dependensi (paket bergantung
ke aplikasi). Kalau nanti ada konsumen React kedua (desktop wrapper Tauri/Electron), barulah
komponen presentational diekstrak ke `components/` dengan props-only.

## 7. Aturan pemakaian

- **Jangan membuat paket yang tidak dipakai.** Setiap paket yang diisi harus punya konsumen nyata
  di `apps/server` atau `apps/web`, plus unit test.
- Folder yang belum diisi **tetap dipertahankan** dengan `.gitkeep` (keputusan pemilik proyek);
  pengisian dilakukan bertahap per paket, bukan sekaligus. `.gitkeep` dihapus hanya di folder yang
  sudah berisi kode.
- Setiap paket baru wajib didaftarkan di `build:packages` (`package.json` root) dan punya
  `tsconfig.json` yang meng-extend `configs/typescript/base.json`.
- Paket yang dipakai web **tidak perlu alias Vite**: web memakai `moduleResolution: "bundler"`
  dan npm workspaces sudah menautkan `node_modules/@datapro/*`, jadi cukup `import … from
  '@datapro/shared'`.
- Kode plugin boleh mengimpor **hanya** `@datapro/plugin-sdk` dan `@datapro/ui` (di-bundle esbuild);
  keduanya harus sudah dibangun sebelum plugin dijalankan (`npm run build:packages`).
- `plugin-sdk` root/`server`/`client` wajib bebas runtime dependency; skema zod hanya boleh muncul di
  subpath `@datapro/plugin-sdk/manifest` (dipakai host, tidak pernah dikirim ke iframe).
