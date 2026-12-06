# Changelog

All notable changes to **DataPro Admin Panel** are documented in this file.

The format follows [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH` (`x.*.*`, `*.x.*`, `*.*.x`).  
Per project policy, **every update** (`x.*.*`, `*.x.*`, or `*.*.x`) must update this changelog and the relevant files in `docs/`.

## [1.2.1] - 2026-12-04

### Fixed
- **`create-datapro` bisa memasang "aplikasi" palsu.** Saat paket baru berstatus *staged publishing*,
  npm hanya menerbitkan placeholder `0.0.0-stage` berisi `package.json` (`"stub": true`) + README —
  367 byte. Sebelumnya scaffolder mengekstraknya dan menyatakan pemasangan berhasil. Sekarang isi
  arsip diperiksa (`lib/appArchive.mjs`): `stub: true`, versi placeholder, nama paket lain, versi yang
  tidak cocok dengan permintaan, atau struktur aplikasi yang tidak lengkap
  (`apps/server/package.json`, `apps/web/package.json`, `scripts/start.mjs`) semuanya ditolak.
- **`latest` yang menunjuk placeholder** kini dideteksi sebelum mengunduh, dengan pesan yang menyebut
  langkah perbaikannya (`npm stage list` → `npm stage approve <id>`), dan scaffolder jatuh ke tarball
  tag GitHub bila versinya diketahui.

### Added
- Opsi **`--source npm|github|auto`** untuk memaksa sumber unduhan.
- `docs/development/PUBLISHING.md`: bagian **"Kalau `npm publish` berhenti di `0.0.0-stage`"** —
  arti placeholder, `npm stage list/view/approve/reject`, larangan publish ulang versi yang sama,
  batas 30 hari, dan cara mendeprekasi placeholder.
- README: catatan agar pengguna memakai `--version <x>` selama paket masih menunggu persetujuan.
- **`docs/screenshots/` — galeri 24 tangkapan layar asli** (14 desktop, 3 tema gelap, 7 mobile) beserta
  `capture.mjs` yang menghasilkan semuanya dari satu perintah. README kini menampilkan empat di antaranya.

### Catatan
- Tidak ada perubahan pada kode server/web; versi dinaikkan karena `create-datapro` (1.0.1) ikut
  dipaketkan di dalam rilis aplikasi.

## [1.2.0] - 2026-12-04

### Added
- **`npx create-datapro` — pemasangan tanpa `git clone`.** Paket baru
  `packages/create-datapro` (6,9 KB, tanpa dependensi) mengunduh rilis dari registry npm,
  mengekstraknya, memulihkan `package-lock.json` dari tag rilis, lalu menjalankan `npm install`.
  Setelah itu `npm start` mengurus wizard, build, dan server.
  - Ekstraksi `.tar.gz` dilakukan di JavaScript, jadi tidak butuh `git` maupun `tar` — jalan di
    Linux, macOS, Windows, Termux.
  - Sumber unduhan: registry npm lebih dulu, tarball tag GitHub sebagai cadangan.
  - `DATAPRO_REGISTRY` bisa diarahkan ke registry lain (mis. Verdaccio).
  - Opsi: `--version`, `--skip-install`, `--force`, `--yes`, `--help`.
- **`docs/development/PUBLISHING.md`** — checklist rilis dua paket, verifikasi pasca-terbit,
  jebakan yang perlu diingat (tag wajib, lockfile tidak ikut ter-publish), dan cara membatalkan rilis.
- README: bagian **"Install from npm (no `git clone`)"** di atas Quick start.

### Changed
- `package.json` root tidak lagi `private`, dengan `publishConfig.access: public`, deskripsi, dan
  kata kunci — supaya paket aplikasi bisa diterbitkan ke npm.
- **`package-lock.json` tidak pernah ikut tarball npm** (perilaku npm). Tanpa penanganan khusus,
  instalasi lewat scaffolder akan me-resolve ulang seluruh pohon dependensi — persis kondisi yang
  memicu bug arborist `edgesOut` saat lockfile kosong. Karena itu scaffolder mengambil lockfile dari
  `raw.githubusercontent.com/…/v<versi>/package-lock.json`; bila tag belum ada, instalasi tetap
  berjalan tanpa lockfile dan `npm start` memperbaiki sendiri.

### Catatan
- `datapro-admin-panel` **tidak** dimaksudkan untuk `npm install` biasa: dependensi internal
  (`"@datapro/contracts": "*"`) hanya valid di dalam struktur workspace, sehingga pemasangan sebagai
  dependensi akan berakhir `404` seperti v1.0.0. `create-datapro` mengekstrak arsip, bukan memasangnya
  sebagai dependensi.

## [1.1.1] - 2026-12-04

### Fixed
- **`npm run start:prod` bisa menyajikan kode usang tanpa peringatan.** Perintah ini menjalankan
  `node apps/server/dist/index.js` apa adanya, jadi setelah `git pull` / mengekstrak rilis baru
  tanpa `npm run build`, server tetap berjalan dengan kode lama — log dan perilakunya versi lama,
  padahal `package.json` sudah versi baru. Sekarang `start:prod` memeriksa kesegaran build lebih
  dulu dan membangun ulang bila perlu (perilaku sama dengan `npm start`). Untuk benar-benar tanpa
  pemeriksaan, jalankan `node apps/server/dist/index.js` langsung.
- **Build usang kini terdeteksi dari versi, bukan hanya mtime.** Setiap build server menulis
  `apps/server/dist/build-info.json` (`version`, `builtAt`, `node`). `npm run doctor` dan
  `scripts/start.mjs` membandingkannya dengan `package.json`, sehingga `dist` lama yang mtime-nya
  justru lebih baru (mis. hasil ekstrak zip di atas folder lama) tidak lagi dianggap mutakhir.
- **Peringatan di dalam server**: bila `APP_VERSION` yang terkompilasi berbeda dari `package.json`,
  server mencetak `WARN Kode server yang berjalan masih vX, sedangkan sumber sudah vY. Jalankan:
  npm run build`.

### Changed
- `npm run doctor` menampilkan versi hasil build, bukan hanya "mutakhir".
- README: baris `start:prod`, bagian "Run the build without dev mode", dan satu baris troubleshooting
  ("log masih JSON dua baris per request" → build lama).

### Added
- Uji: `checkBuildVersion`/`readBuildInfo` (start), `readManifestVersion`/`isBuildStale` (server),
  plus empat uji `start:prod`/doctor untuk build basi, penanda hilang, dan build yang sudah mutakhir.

## [1.1.0] - 2026-12-04

### Changed
- **Log terminal dirapikan.** Sebelumnya setiap kejadian ditulis sebagai satu baris JSON pino mentah, dan setiap
  request menghasilkan **dua** baris (`incoming request` + `request completed`) lengkap dengan dump objek `req`/`res`
  — termasuk untuk aset statis seperti `.js`, `.css`, dan `.woff2`. Sekarang satu baris per kejadian, satu baris per
  request, dengan kolom sejajar dan warna per kelas status (hijau `2xx`, sian `3xx`, kuning `4xx`, merah `5xx`).
- **Banner startup** menggantikan baris-baris lepas: versi, URL, cara login, folder data, folder UI, dan mode log.
- **Mode ganda**: `pretty` (bawaan saat stdout terminal) dan `json` (bawaan saat di-pipe/container). Dipaksa dengan
  `LOG_FORMAT=pretty|json`; level dengan `LOG_LEVEL` (`trace`…`fatal`). Image Docker kini menyetel `LOG_FORMAT=json`.
- **Aset statis turun ke level `debug`**, sehingga satu kali buka dashboard tidak membanjiri terminal; error tetap
  selalu tampil. Pesan lifecycle `start` juga turun ke `debug` (pesan `stop` tetap `info`).
- `disableRequestLogging` yang sudah deprecated di Fastify 5.12 diganti `LogController` khusus
  (`SingleLineLogController`) — tidak ada lagi peringatan deprecation saat server mulai.

### Added
- **`GET /api/v1/system/info`** dan banner memakai satu sumber versi (`apps/server/src/version.ts`, `APP_VERSION`);
  uji baru gagal bila konstanta itu menyimpang dari `package.json`.
- Uji baru: `apps/server/src/logging/logFormat.test.ts`, `requestLog.test.ts`, `logger.test.ts`, `version.test.ts`
  (format baris, pemotongan path, warna status, buffering antar-potongan, mode json, redaksi, banner).

### Security
- **Query string tidak pernah masuk log**: `/api/v1/connections?token=…` dicatat sebagai `/api/v1/connections`.
- **Celah redaksi ditutup**: `createLoggerRedactOptions()` hanya mendaftar pola `*.password`, `*.token`, dan
  sejenisnya, sehingga field sensitif di **akar** objek log (`{ password: … }`) tidak tersensor dan ikut tercetak.
  Kini path top-level (`password`, `secret`, `token`, `blowfishSecret`, `authorization`, `cookie`, dst.) juga
  diredaksi menjadi `[REDACTED]`.

## [1.0.2] - 2026-12-04

### Fixed
- **Clone baru kini selalu bisa langsung `npm start`**, walau `package-lock.json` di repo masih menunjuk registry
  untuk paket `@datapro/*`. Sebelum langkah install, `scripts/start.mjs` mengaudit lockfile; bila menemukan entri
  internal tanpa `"link": true` (atau file yang rusak sintaks), lockfile dipindahkan ke
  `package-lock.json.bak-<waktu>` lalu install dijalankan ulang — tanpa langkah manual.
- **Pemulihan saat install gagal berlapis**: (1) install biasa → (2) lockfile dikarantina **dan `node_modules`
  sisa install lama dibuang** lalu install ulang → (3) `--legacy-peer-deps` → (4) `--max-old-space-size=2048`
  yang **digabung** dengan `NODE_OPTIONS` yang ada (tidak menimpa flag lain).
- **Galat npm `Cannot read properties of null (reading 'edgesOut')`**: bug arborist npm 10 saat menyusun *peer set*
  dari lockfile kosong (terpicu oleh `vitest`). Selain `node_modules` setengah jadi dibersihkan, `npm start` kini
  jatuh ke `--legacy-peer-deps` sebagai jalan terakhir. Terverifikasi pada clone bersih dengan lockfile rusak:
  install → build → server hidup, `GET /` = `200`.

### Added
- **`npm run doctor`** — laporan satu layar: versi Node & npm, kesehatan lockfile (termasuk daftar entri
  bermasalah), keberadaan `node_modules`, apakah `@datapro/*` benar-benar tertaut ke folder workspace,
  konfigurasi (username/mode password), dan status hasil build. Kode keluar `1` bila ada yang perlu diperhatikan.
- **`--dry-run`** pada `npm start` untuk menjalankan seluruh langkah kecuali server (dipakai CI/uji).
- **`npm run start:prod`** — menjalankan server hasil build saja (`node apps/server/dist/index.js`),
  tanpa install ulang, tanpa wizard, tanpa Vite. Untuk mesin yang sudah terpasang/bisa langsung dipakai.
- **README bagian "Run the build without dev mode"**: urutan produksi lengkap (install → setup → build →
  serve), perintah pembaruan, tabel variabel lingkungan (`DATAPRO_PORT`, `DATAPRO_HOST`,
  `DATAPRO_CONFIG_PATH`, `DATAPRO_STORAGE_DIR`, `NODE_ENV`), serta contoh unit systemd dan pm2.
- `tests/start/self-heal.test.ts` — 8 uji yang menirukan repo rusak dengan `npm` palsu di `PATH`: lockfile basi,
  lockfile rusak sintaks, gagal 404 lalu pulih, OOM 137 lalu pulih, serta kasus tanpa install.

## [1.0.1] - 2026-12-04

### Fixed
- **`npm install` gagal dengan `404 Not Found - GET /@datapro%2fcontracts`** pada clone baru. Saat seluruh paket
  dinaikkan ke `1.0.0`, `packages/plugin-sdk` masih mematok `"@datapro/contracts": "0.30.0"`; npm menganggapnya
  dependensi registry publik (bukan workspace) sehingga permintaan ke npmjs.com berakhir 404. Sekarang dipatok `"*"`
  (selalu memakai workspace lokal) dan `package-lock.json` diregenerasi — seluruh entri `@datapro/*` di lockfile
  berbentuk `link` ke folder workspace, tidak ada lagi yang menunjuk registry.
- **CI tidak akan menangkap kelas bug ini lagi**: `npm ci` pada workflow memvalidasi konsistensi lockfile terhadap
  manifest, sehingga pin versi internal yang salah langsung gagal sebelum rilis.

### Changed
- `npm start` kini mencetak saran perbaikan bila `npm install` atau `npm run build` gagal — termasuk kasus 404
  `@datapro/*` (lockfile basi), kode 137/OOM (Termux & VPS kecil), dan `tsc: not found` (devDependency hilang).
- README: tiga baris troubleshooting baru untuk ketiga kasus di atas.
- Semua `package.json` naik ke `1.0.1`.

## [1.0.0] - 2026-12-04

Rilis publik pertama. Fokus: **pengguna baru bisa `git clone` → `npm start` → langsung pakai**, dan satu proses
melayani UI + API.

### Added
- **`npm start` satu perintah untuk semuanya** (`scripts/start.mjs`): cek versi Node → `npm install` bila perlu →
  wizard bila konfigurasi belum ada → `npm run build` bila hasil build belum ada/lebih tua dari sumber →
  jalankan server. Tiap langkah idempoten dan bisa dilewati (`--no-install`, `--no-build`, `--force-build`).
- **Wizard penyiapan pertama** (`scripts/setup.mjs`, juga `npm run setup`): pertanyaan bertahap seperti installer
  Laravel — akses LAN (y/N), port, username admin, aktifkan password (y/N, input tersembunyi, konfirmasi),
  folder penyimpanan. Menulis `datapro.config.json` (mode `600`), membuat secret 64-hex, menyiapkan folder
  `storage/`, dan menetapkan `allowNoPassword` sesuai jawaban. Mendukung mode non-interaktif
  (`--yes`, `--port`, `--host`, `--username`, `--password`, `--storage`, `--config`) dan variabel lingkungan
  `DATAPRO_HOST`, `DATAPRO_PORT`, `DATAPRO_ADMIN_USERNAME`, `DATAPRO_ADMIN_PASSWORD` untuk Docker/CI.
- **Server menyajikan UI hasil build** (`bootstrap/staticWeb.ts`): `apps/web/dist` dilayani dari proses yang sama
  dengan API — satu port (`:8080`), SPA fallback untuk rute klien, cache `immutable` untuk aset ber-hash,
  `no-cache` untuk `index.html`, perlindungan path traversal, dan `/api`+`/ws` tidak pernah ditelan fallback.
  Sebelumnya hasil `npm run build` tidak pernah tersaji sehingga UI hanya bisa dibuka lewat Vite dev server.
- **7 unit test** untuk penyajian web (fallback SPA, traversal, tipe konten, cache, `/api` 404) dan
  **6 test wizard** yang menjalankan `scripts/setup.mjs` sebagai proses nyata lewat stdin.
- `docs/development/QUICKSTART.md` — panduan pemasangan per platform (Termux, Linux, macOS, Windows, Docker).
- `engines.node: ">=20.19.0"` di semua workspace.
- **Lisensi MIT** (`LICENSE`, © 2026 PrixmaStudio) + badge lisensi, bagian *License* di README, dan metadata
  publik di `package.json` (`license`, `author`, `repository`, `homepage`, `bugs`) untuk
  `github.com/reyhanitsme/datapro-admin-panel`.
- `.github/workflows/ci.yml` — CI: build paket, typecheck, lint, test pada Node 20 & 22, plus build image Docker.
- `RELEASE_NOTES_v1.0.0.md` — bahan halaman release GitHub.

### Changed
- **README ditulis ulang untuk publik**: apa itu DataPro, fitur, syarat, quick start satu perintah, transkrip wizard,
  setup manual/CI, referensi konfigurasi + env, tabel skrip, akses dari perangkat lain, Docker, keamanan, tabel
  dukungan engine, struktur proyek, troubleshooting, upgrading, kontribusi.
- Rate limiter tidak lagi menghitung permintaan aset statis (hanya `/api` dan `/ws`), sehingga memuat UI tidak
  menghabiskan kuota 600 permintaan/menit.
- `Dockerfile` disederhanakan: menyalin semua workspace sekaligus (sebelumnya hanya sebagian `package.json` sehingga
  `npm ci` berisiko gagal), tanpa build tools tambahan, dan `CMD` memakai `scripts/start.mjs`.
- `docker-compose.yml`: konfigurasi disimpan di volume `datapro-config` (tidak lagi me-mount `./config.json` yang
  keliru), password awal bisa diberikan lewat `DATAPRO_ADMIN_PASSWORD`.
- `scripts/start-prod.sh` kini hanya meneruskan ke `scripts/start.mjs`.
- Semua `package.json` (termasuk `packages/adapters/*`) naik ke `1.0.0`.

### Fixed
- **Mode tanpa password bisa ditembus saat password sudah diatur.** `allowNoPassword: true` + password terisi masih
  menerima login dengan password kosong; sekarang mode tanpa password hanya berlaku bila password memang kosong.
- **Adapter/versi tidak ikut naik** pada rilis sebelumnya (`packages/adapters/*` tertinggal di `0.30.0`).
- Dokumentasi `QUERY_ENGINE.md` menyebut `node:sqlite`/`DatabaseSync`; yang benar adalah **`sql.js` (WASM)** — perilaku
  sinkron yang menyebabkan batas waktu perlu lapis `enforceDeadline` tetap sama.

## [0.33.0] - 2026-12-04

### Added
- **`scripts/cleanup-legacy.sh`** (+ `npm run cleanup` / `npm run cleanup:dry`) — perintah idempoten untuk
  membuang sisa berkas tahap lama: folder kosong, folder placeholder (`.gitkeep` saja), `.gitkeep` basi,
  duplikat scaffolding Vite di root (`index.html`, `vite.config.ts`, `tsconfig.app.json`,
  `tsconfig.node.json`, `public/`), manifest plugin ganda, dan berkas web yatim
  (`ViteSetupPage.tsx`, `styles/App.css`, `assets/hero.png`, `features/database-explorer`,
  `features/document-viewer`). Setiap langkah hanya berjalan bila sasarannya ada, dan tidak pernah
  menyentuh `node_modules`, `dist`, `.git`, isi `storage`, serta berkas paket/config.

### Removed
- Folder placeholder tanpa konsumen: `packages/import-export/src/exporters`,
  `packages/import-export/src/importers`, `packages/security/src/authorization`,
  `packages/shared/src/types`, `packages/ui/src/components`, `tests/fixtures`, `tests/mocks`.
- `.gitkeep` basi di folder yang sudah berisi berkas (`apps/server/src/websocket`, `docs/*`,
  `packages/*/src/*`, `scripts`, `tests/e2e`, `tests/integration`, `plugins/community`,
  `plugins/official`) — total 17 berkas.
- Berkas mati yang tidak dirujuk kode mana pun: `apps/web/src/components/data-grid/useDataGrid.ts`,
  `apps/web/src/services/queryKeys.ts`, `apps/web/public/icons/app-icon.svg`, serta dua folder feature
  kosong `apps/web/src/features/{database-explorer,document-viewer}`.

### Changed
- `packages/ui/src/components` tidak lagi dipertahankan sebagai placeholder; komponen bersama tetap
  berada di `packages/ui/src/{themes,icons,primitives}` (lihat `docs/architecture/PACKAGES_MAP.md` §6).

### Verification
- build, typecheck, lint, dan 57 berkas/355 test tetap hijau setelah pembersihan (tidak ada impor yatim).

## [0.32.0] - 2026-12-04

### Added
- **`@datapro/core` → `query-engine/` (baru dipakai)** — `QueryEngine` untuk batas waktu, pembatalan, dan
  pemantauan kueri aktif: `run()`, `cancel()` (menolak pembatalan lintas koneksi), `clear()`,
  `active()`/`activeCount()`, `resolveTimeout()` (jepit 1 dtk–300 dtk, bawaan 30 dtk), serta
  `QueryTimeoutError`/`QueryCancelledError` + konstanta `QUERY_TIMEOUT_{MIN,MAX,DEFAULT}_MS`.
  **11 unit test** tanpa Fastify/database.
- Kemampuan engine **`serverSideCancel`** (mysql, mariadb, postgresql) untuk menjaga `KILL QUERY` dan
  `pg_cancel_backend()`.
- `docs/architecture/QUERY_ENGINE.md`.
- `lifecycle.onStop('active-queries')` — kueri aktif dibatalkan **sebelum** koneksi database diputus.
- Opsi `enforceDeadline` (bawaan `true`) + `QueryTimeoutError.elapsedMs` — lihat *Fixed*.

### Changed
- `queryCancellationService` menyusut 114 → **78 LOC**: registri & timeout pindah ke core, sisanya hanya
  SQL pembatalan spesifik engine.
- Skema zod route `/query` memakai `QUERY_TIMEOUT_MIN_MS`/`QUERY_TIMEOUT_MAX_MS` (tidak ada lagi literal
  `1000`/`300_000`).
- Semua `package.json` workspace naik ke `0.32.0`.

### Fixed
- **Batas waktu kueri tidak berlaku untuk SQLite.** Adapter SQLite memakai `sql.js` (WASM)
  yang sinkron: selama kueri berjalan event loop terblokir, timer batas waktu tidak pernah dieksekusi, dan
  kueri 13 detik dengan `timeoutMs: 1000` tetap dianggap **sukses**. Sekarang `QueryEngine` memeriksa
  tenggat setelah runner selesai (`enforceDeadline`), sehingga batas waktu dihormati juga pada driver
  sinkron — hasil yang melewati tenggat dibuang dan dikembalikan sebagai `QUERY_ERROR`
  *"Eksekusi query melewati batas waktu (1 detik)."* Komputasi di sisi database tetap tidak bisa
  diinterupsi (batasannya didokumentasikan di `docs/architecture/QUERY_ENGINE.md` §5).

### Removed
- **Lima folder kosong di `packages/core/src/` dihapus** (beserta `.gitkeep`): `permission-engine/`,
  `plugin-engine/`, `event-system/`, `connection-manager/`, `metadata-engine/`. Tidak ada konsumen, dan
  folder kosong membuat struktur terlihat belum jadi. Folder akan dibuat saat kodenya ditulis.
- `.gitkeep` basi di `registry/` dan `adapter-manager/` (folder tersebut sudah berisi kode).
  Hasilnya: `packages/core/src/` **tanpa satu pun folder kosong**.

## [0.31.0] - 2026-12-04

### Added
- **`@datapro/core` → `engine/` (baru dipakai)** — satu tabel kemampuan untuk 6 engine × 14 kemampuan:
  - `supports()`, `capabilitiesOf()`, `assertCapability()` (+ `EngineCapabilityError`), `capabilityMatrix()`,
    `enginesSupporting()`, `CAPABILITY_LABELS`, `ENGINE_CAPABILITIES`.
  - `connectionDefaultsFor()` + `applyEngineDefaults()` — port/host/database/username/SSH/SSL/authMode per
    engine, termasuk pembuangan placeholder milik engine sebelumnya (`main`, `0`).
  - `sqlDialect()`, `queryMode()`, `sampleQuery()`, `engineIdsForMode()` — dialek formatter dan mode editor
    (`sql`/`json`/`command`).
  - **34 unit test** (termasuk uji konsistensi port dengan `ENGINE_DEFAULT_PORTS` milik `@datapro/shared`).
- **`@datapro/core` → `lifecycle/` (baru dipakai)** — `LifecycleManager`: `onStart`/`onStop` unik per nama
  (+ `unsubscribe`), eksekusi **LIFO**, timeout per langkah, isolasi kegagalan (`continueOnError`),
  idempoten, `state` + `LifecycleReport`. **8 unit test**.
- `sshTunnelService.closeAll()` dan `connectionService.disconnectAll(config)` untuk kebutuhan shutdown.
- Dokumen baru: `docs/architecture/ENGINE_CAPABILITIES.md` dan `docs/architecture/LIFECYCLE.md`.

### Changed
- **Perbandingan `engine === '…'` turun 171 → 131** (web 73 → 35, server 98 → 96):
  - `dbUserService`: daftar/buat/hapus user memakai `supports()`/`assertCapability()`.
  - `backupService`: mode `native` dijaga `assertCapability(engine,'nativeBackup')`.
  - `monitoringService`: engine tanpa kemampuan `sessionList` dilewati lebih awal.
  - `ConnectionsPage`: tabel port lokal dihapus; payload, default form, field file SQLite, serta
    ketersediaan SSH/username memakai `connectionDefaultsFor()`/`applyEngineDefaults()`.
  - `UsersPage`: input *Host Scope* muncul berdasarkan `supports(engine,'userHostScope')`.
  - `QueryEditorPage` & `DatabaseSidebar`: dialek formatter, label sisip tabel, placeholder, dan template
    kueri memakai `sqlDialect()`/`queryMode()`.
- `bootstrap/app.ts`: scheduler backup, tunnel SSH, dan pemutusan koneksi database kini dikelola
  `LifecycleManager` (bukan `setInterval` + `clearInterval` lepas di `onClose`).
- Semua `package.json` workspace naik ke `0.31.0`.

### Fixed
- **Server tidak menangani `SIGINT`/`SIGTERM`** — sebelumnya tidak ada handler sinyal sama sekali:
  interval scheduler backup tidak dibersihkan, tunnel SSH dibiarkan terbuka, dan handle adapter
  (SQLite) tidak di-disconnect saat proses berhenti. Sekarang `index.ts` memanggil `app.close()` dengan
  pengaman 10 detik dan `lifecycle.stop()` melepas sumber daya dalam urutan LIFO.
- **Default form koneksi bocor antar engine** — membuka form (engine kosong) lalu memilih PostgreSQL
  mengisi kolom database dengan string kosong, bukan `postgres`. Sekarang nilainya eksplisit dan konsisten
  dengan `connectionDefaultsFor()`.
- **Host `localhost` tertinggal** — berpindah dari SQLite (host `localhost`) ke engine server kini
  mengembalikan host ke `127.0.0.1` alih-alih membawa nilai lama.

## [0.30.0] - 2026-12-04

### Added
- **`@datapro/plugin-sdk` (baru dipakai)** — kontrak plugin bertipe di atas runtime sandbox yang sudah ada:
  - `permissions.ts`: `PERMISSIONS` (10 izin sebagai enum tertutup), `KNOWN_PERMISSIONS`, `can()`,
    `describePermission()`, `unknownPermissions()`.
  - `manifest.ts`: `pluginManifestSchema`, `parsePluginManifest()` (pesan bahasa Indonesia),
    `hasRunnableEntry()`, `summarizePermissions()`.
  - `server/`: `defineServerPlugin()` (validasi `"METHOD /path"`), `resolveRouteHandler()`,
    `normalizeRouteKey()`, tipe `PluginContext`/`PluginDbApi`/`PluginStorageApi` yang identik dengan
    yang disuntikkan host.
  - `client/`: `defineClientPlugin()`, `getPluginHost()` (galat jelas bila di luar host),
    `callPluginApi()`, `hasPermission()` — menghapus kebutuhan `declare const DataProPlugin`.
  - `testing/`: `createMockContext()`, `createMockRequest()`, `createMockClientHost()`.
  - **32 unit test**. Subpath `/manifest` terpisah agar bundle plugin tidak membawa zod
    (`client.js` plugin ERD tetap ±14 KB).
- **`@datapro/ui` (mulai diisi)** — tiga lapis framework-agnostic:
  - `themes/`: `themeTokens` (terang/gelap), `themeCssVariables()`, `themeCssBlock()`, `applyTheme()`,
    `CSS_VARIABLE_BY_TOKEN`.
  - `icons/`: 6 ikon SVG inline sebagai string (aman untuk CSP iframe, tanpa jaringan).
  - `primitives/`: `createButton`, `createBadge`, `createCard`, `createTable`, `createCodeBlock`,
    `createText`, `createIcon`, `createUiContext`.
  - **24 unit test** (memakai stub DOM minimal — tanpa menambah dependensi jsdom).
- `plugins/tsconfig.json` + script `npm run typecheck:plugins`: seluruh `plugins/**/*.ts` (server &
  client) kini ikut typecheck terhadap tipe SDK sebenarnya.
- `apps/server/src/services/pluginManifests.test.ts`: semua `plugin.json` di repo divalidasi
  terhadap skema SDK, sehingga salah ketik izin di disk tidak lolos.
- `docs/plugins/PLUGIN_SDK.md`: panduan SDK (RPC + izin, import yang diizinkan, primitif UI,
  mock untuk test, batasan sandbox).

### Changed
- **Plugin contoh dimigrasi ke SDK**: `erd-pro-exporter` (official) dan `hello-db-stats` (community)
  tidak lagi mendeklarasikan `interface PluginContext`/`HostSdk` sendiri, dan tidak lagi menyusun
  UI lewat `document.createElement` + warna hardcoded — sekarang memakai `@datapro/ui`
  (`createCard`, `createButton`, `createBadge`, `createTable`, `createCodeBlock`).
- `erd-pro-exporter`: kegagalan membaca metadata koneksi kini dicatat ke log aplikasi (`ctx.log`)
  alih-alih ditelan `catch {}` kosong.
- `hello-db-stats`: tambah route `POST /reset` (mereset penghitung `hits` di plugin storage).
- `routes/plugins.ts`: registrasi plugin memakai `parsePluginManifest()` dari SDK; balasan 400
  menyertakan array `issues` lengkap.
- `pluginLoaderService.ts`: pemeriksaan izin RPC memakai konstanta `PERMISSIONS.*`, bukan literal
  string yang tersebar.
- `SandboxedPluginHost.tsx`: chrome iframe memakai `themeTokens`/`themeCssVariables()` dari
  `@datapro/ui`, bukan hex hardcoded.
- `build:packages` menyertakan `plugin-sdk` dan `ui`; `npm run typecheck` kini juga menjalankan
  `typecheck:plugins`.
- Semua `package.json` workspace naik ke `0.30.0`.

### Fixed
- **Import paket di dalam plugin** — esbuild sebelumnya memblokir *semua* import non-relatif; kini
  `@datapro/plugin-sdk` dan `@datapro/ui` diizinkan dan ikut di-bundle, dengan batas kontainmen
  diperluas ke folder paket workspace (tetap tidak bisa keluar dari `packages/` + folder plugin).
- **Validasi izin plugin** — `permissions: ["metadata:readd"]` dulu diterima dan menghasilkan plugin
  tanpa akses sama sekali; sekarang ditolak `400` dengan daftar izin valid.
- **Urutan pesan validasi** — petunjuk izin tidak dikenal kini berada di `issues[0]`, sehingga pesan
  yang ditampilkan UI informatif (bukan teks mentah zod).

## [0.29.0] - 2026-12-04

### Added
- **`@datapro/shared` (baru dipakai)** — satu sumber kebenaran untuk konstanta & format:
  - `constants/engines.ts`: `ENGINE_IDS`, `ENGINE_LABELS`, `ENGINE_DEFAULT_PORTS`, `SQL_ENGINES`,
    `NOSQL_ENGINES`, `isSqlEngine()`, `isNoSqlEngine()`, `engineLabel()`.
  - `constants/pagination.ts`: `DEFAULT_PAGE_SIZE` (50), `MAX_PAGE_SIZE` (500), `PAGE_SIZE_OPTIONS`,
    `EXPORT_ROW_LIMIT`, `clampPage()`, `clampPageSize()`, `pageOffset()`.
  - `utilities/format.ts`: `formatBytes`, `formatUptime`, `formatPercent`, `formatCompactNumber`,
    `formatDateTimeId`.
  - `schemas/pagination.ts`: `paginationQuerySchema` (zod, `z.coerce` untuk query string).
  - Konsumen: `apps/server` (`utils/sqlIdentifier.ts`, skema baris tabel) **dan** `apps/web`
    (Dashboard, Monitoring, Backup). **16 unit test**.
- **`@datapro/backup` (baru dipakai)**:
  - `backup-engine/checksum.ts` — `sha256Hex()`, `verifyChecksum()` dengan `actual`/`expected`.
  - `backup-engine/manifest.ts` — `parseManifest()` (toleran terhadap entri cacat), `serializeManifest()`,
    `upsertManifestEntry()`, `removeManifestEntry()`, `findManifestEntry()`, `summarizeManifest()`.
  - `restore-engine/preflight.ts` — `runRestorePreflight()`: menolak `NOT_CONNECTED` /
    `CHECKSUM_MISMATCH` **sebelum** perintah restore dijalankan.
  - `schedulers/schedule.ts` — `INTERVAL_MS`, `computeNextRun()`, `isScheduleDue()`,
    `retryDelayMs()` (5 menit), `describeInterval()`.
  - `backupService.ts` memakai seluruh modul di atas; `INTERVAL_MS`/`sha256Hex`/parsing manifest
    manual di service dihapus. **20 unit test**.
- **`@datapro/monitoring` (baru dipakai)**:
  - `metrics/cpuSampler.ts` — `computeCpuSample()` murni + `CpuSampler` dengan dependensi di-inject.
  - `metrics/memory.ts` — `toMegabytes()`, `memoryPercent()`, `memoryPressure()`.
  - `activity/logBuffer.ts` — `ActivityLogBuffer` (ring buffer 100 entri, `countByLevel()`).
  - `performance/rollingStats.ts` — `mean`, `maxValue`, `percentile` (interpolasi linear),
    `summarizeSeries`, `RollingWindow`.
  - `GET /api/v1/monitoring` kini menyertakan `performance` (`samples`, `cpuAveragePercent`,
    `cpuPeakPercent`, `cpuP95Percent`) dari 30 sampel CPU terakhir. **20 unit test**.
- `docs/architecture/PACKAGES_MAP.md` diperbarui: status ketiga paket, tabel duplikasi yang dihapus,
  dan bagian khusus yang menjelaskan **kenapa `@datapro/ui` sengaja belum diisi**.

### Changed
- `formatBytes` & `formatUptime` tidak lagi terduplikasi di 3 file web; keduanya diimpor dari
  `@datapro/shared` (`backupFormatters.ts` me-re-export `formatBytes` agar import lama tetap valid).
- `formatBackupTimestamp` kini alias dari `formatDateTimeId` di paket.
- `SQL_ENGINES` di `utils/sqlIdentifier.ts` di-re-export dari `@datapro/shared`.
- `build:packages` menyertakan `shared`, `backup`, dan `monitoring` (urutan: contracts → shared →
  core → backup → monitoring → import-export → security → adapters).
- Semua `package.json` workspace naik ke `0.29.0`.

### Fixed
- **CPU monitor** — load average non-finite (mis. `NaN` di sebagian platform) sekarang diabaikan;
  sebelumnya nilai tersebut bisa membuat `cpuPercent` jatuh ke 0 atau melonjak ke 100.
- **Manifest backup** — entri manifest yang kehilangan field wajib (`id`/`fileName`/
  `checksumSha256`) kini dibuang saat dibaca, sehingga daftar backup tidak lagi menampilkan baris
  setengah valid yang membuat restore gagal dengan pesan membingungkan.
- **Rolling window metrik** — nilai non-finite tidak lagi masuk ke jendela statistik, jadi
  rata-rata/p95 tidak pernah menjadi `NaN`.

## [0.28.0] - 2026-12-04

### Added
- **`@datapro/core` (baru dipakai)** — `AdapterRegistry` + `adapter-manager`:
  - `AdapterRegistry` (`packages/core/src/registry/adapterRegistry.ts`) mengelola peta
    engine → adapter secara malas (lazy) dan meng-cache satu instance per engine, dengan
    `register()`, `get()`, `has()`, `listEngines()`, `reset()`, `resetAll()`.
  - `adapterEntries()` + `singletonFactory()` (`adapter-manager/`) untuk pendaftaran deklaratif.
  - Paket **tanpa dependensi driver**; pendaftaran adapter tetap di `apps/server`.
  - **6 unit test** (lazy init, cache, registrasi ulang, reset, listEngines terurut).
- **`@datapro/import-export` (baru dipakai)** — parser & format:
  - `parsers/delimitedParser.ts`: CSV/TSV RFC 4180 yang memindai **karakter**, bukan per baris.
    `parseDelimited()` mengembalikan `{ headers, rows, mismatchedRows }`, mendukung kutip ganda
    ter-escape, newline di dalam sel, CRLF, BOM Excel, header kosong (`column_N`), baris komentar,
    dan mode tanpa header.
  - `parsers/jsonParser.ts`: array of object, objek pembungkus (`{ "users": [...] }` dengan
    `tableName`), objek tunggal, dan **NDJSON**; error JSON rusak diberi pesan jelas.
  - `formats/formatDetector.ts`: `detectFormatFromFilename`, `detectFormatFromContent`,
    `detectImportFormat` (`csv`/`tsv`/`json`/`ndjson`/`sql`/`xlsx`/`unknown`).
  - `formats/delimitedSerializer.ts`: serializer ekspor CSV/TSV dipindahkan apa adanya.
  - **34 unit test** (parser, serializer, detektor format).

### Changed
- **`ConnectionService.getAdapter()`**: rantai `if (engine === 'sqlite') { … } …` (≈45 baris untuk
  6 engine) diganti `AdapterRegistry`; engine baru kini cukup satu entri `adapterEntries([...])`.
  Adapter tetap dibuat malas + di-cache per engine. Ditambah `listSupportedEngines()`.
- **`routes/importExport.ts`**: `parseDelimitedRows()` dan `parseJsonRows()` lokal (≈110 baris di
  dalam file route) dihapus dan diganti pemakaian paket `@datapro/import-export`. Fungsi
  `parseXlsxRows` tetap di route karena butuh `xlsx`.
- **`utils/index.ts`**: me-re-export serializer dari paket (pemanggil lama tidak rusak);
  `utils/delimitedSerializer.ts` + test-nya dipindah ke paket.
- **`build:packages`**: ikut membangun `@datapro/core` & `@datapro/import-export`.
- **Sidebar**: badge `NEW` pada menu **Table Editor** dan **Schema Diff** dihapus (fitur sudah
  bukan baru lagi).
- **Docs**: tambah `docs/architecture/PACKAGES_MAP.md` — status tiap paket, apa yang sudah jadi
  kode nyata, dan usulan berurutan untuk paket yang masih kosong (`backup`, `monitoring`,
  `shared`), plus alasan `@datapro/ui` sebaiknya belum diisi.

### Fixed
- **Impor CSV dengan sel multi-baris**: parser lama memecah teks per baris sebelum menghormati
  kutip, sehingga satu sel berisi newline (ekspor Excel) menghasilkan baris palsu dan kolom
  bergeser. Parser baru memindai karakter sehingga data terbaca utuh — ada test khusus untuk
  kasus ini.

## [0.27.0] - 2026-12-04

### Changed
- **Data Grid bersama mulai dipakai** (sebelumnya hanya disimpan di `components/data-grid`):
  - **`/monitoring` — tab Active Sessions**: tabel sesi database diganti `<DataGrid density="compact">`
    dengan kolom `Koneksi`/`Session`/`User`/`Database`/`State`/`Query / Command`, sorting per kolom,
    dan truncate pada kolom query.
  - **`/users` — daftar user database**: `<DataGrid>` dengan sorting username/host/role/status,
    badge role & status tetap dipertahankan, serta tombol *Hak Akses* dan hapus dipasang lewat
    `renderRowActions` (bukan lagi `<td>` manual).
  - **`/import-export` — preview file**: kolom dibangun dinamis dari header file (`DataGridColumn`
    hasil `map`), tetap `max-w-[160px] truncate`, dan sekarang bisa diurutkan per kolom.
  - Efek samping positif: ketiga daftar mendapat empty state, `aria-sort`, serta tampilan
    loading/error yang konsisten tanpa kode duplikat per halaman.
- **`DataGrid` kini punya mode sorting tak-terkendali**: bila pemanggil tidak mengirim
  `onSortChange`, klik header langsung mengurutkan `rows` sendiri (asc → desc → tanpa sorting).
  Sebelumnya ikon sort hanya tampil tanpa efek karena state sorting wajib disediakan pemanggil —
  ketahuan saat uji browser di `/users` dan langsung diperbaiki. Mode terkendali (`sort` +
  `onSortChange`) tetap dipakai untuk paging server-side seperti Table Editor.
- **Docs**: `docs/architecture/SHARED_UI_PRIMITIVES.md` kini memuat **peta pemakaian** Data Grid —
  halaman mana yang sudah memakai (`monitoring`, `users`, `import-export`) dan halaman mana yang
  sengaja ditunda (`data-browser`, `table-editor`, `query`, tab `explorer`) beserta alasannya
  (drag-urut kolom, context menu, dan editing inline belum didukung DataGrid).

### Notes
- Data Browser, Table Editor, dan hasil query **tidak dipindahkan** pada rilis ini: ketiganya masih
  memakai TanStack Table dengan kemampuan interaktif khas. Migrasinya menunggu DataGrid mendukung
  reorder kolom + context menu agar tidak ada fitur yang hilang.
- Ikon engine (`EngineIcon` + `public/icons/*.svg`) tetap disimpan untuk pemakaian berikutnya.

## [0.26.0] - 2026-12-04

### Added
- **Adapter MariaDB (`@datapro/adapter-mariadb`, `packages/adapters/mariadb`)**: paket adapter
  mandiri yang mengisi folder `packages/adapters/mariadb/src` yang sebelumnya kosong.
  - `MariaDbAdapter` memakai protokol wire MySQL di atas `MysqlAdapter` (tanpa duplikasi kode
    pool/query/metadata) dengan `engine` dipaksa `mariadb`, lalu menambal perbedaan dialek:
    - `buildMariadbConnectionOptions()` — port `3306`, `charset utf8mb4`, `dateStrings: true`
      (supaya `DATETIME`/`TIMESTAMP` tidak bergeser zona waktu), `multipleStatements: false`,
      opsi TLS tetap diteruskan.
    - `mapMariadbError()` — kode `ER_*`/errno (`1045`, `1049`, `1146`, `1062`, `1205`, `1213`,
      `1290`, `1451`, `1452`) dan error jaringan (`ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND`,
      sertifikat TLS) dipetakan ke pesan Bahasa Indonesia; error asli tetap dikirim sebagai `cause`.
    - `parseMariadbVersion()` — membuang awalan kompatibilitas `5.5.5-`
      (`5.5.5-10.11.6-MariaDB-0+deb12u1` → `MariaDB 10.11.6`).
    - `describeMariadbCapabilities()` — matriks fitur per versi (`supportsJsonType`,
      `supportsCheckConstraints`, `supportsWindowFunctions`, `supportsSystemVersioning`,
      `supportsReturning`, `hasSysSchema`, `supportsAtomicDdl`), disimpan per koneksi saat
      `connect()` dan dihapus saat `disconnect()` lewat `getServerVersion()`/`getCapabilities()`.
  - **16 unit test** dengan driver mysql2 palsu (tanpa server MariaDB): parsing versi, ambang
    kapabilitas, opsi koneksi, pemetaan error, siklus connect/disconnect, delegasi query, dan
    kegagalan akses ditolak.
  - `MysqlAdapter` mendapat opsi `buildConnectionOptions` (dipakai adapter MariaDB, default tetap
    `buildMysqlConnectionOptions`) dan kini menghormati `multipleStatements` dari penyusun opsi.
- **Data Grid bersama (`apps/web/src/components/data-grid`)**: mengisi folder yang sebelumnya
  kosong. `DataGrid.tsx` (header sticky + sorting 3 status, caption tipe, pilihan baris, skeleton,
  empty/error state, kolom aksi, footer paginasi), `dataGridModel.ts` (logika murni sorting,
  pencarian, paginasi, format sel), `useDataGrid.ts` (hook state sisi klien), `dataGridTypes.ts`,
  dan **18 unit test**. Belum disambungkan ke halaman mana pun — disiapkan sebagai fondasi
  Data Browser/Table Editor/hasil query (docs: `docs/architecture/SHARED_UI_PRIMITIVES.md`).
- **Ikon engine (`apps/web/public/icons`)**: mengisi folder yang sebelumnya kosong dengan
  `mariadb.svg`, `mysql.svg`, `postgresql.svg`, `sqlite.svg`, `mongodb.svg`, `redis.svg`,
  `app-icon.svg`, dan `favicon.svg` (SVG murni, tanpa dependensi). Ditambah komponen inline
  `EngineIcon` (`components/common/EngineIcon.tsx`) yang tetap tampil tanpa request jaringan dan
  jatuh ke glyph database generik untuk engine tak dikenal.

### Changed
- **`connectionService`**: engine `mariadb` kini memakai `MariaDbAdapter` (engine `mysql` tetap
  `MysqlAdapter`), sehingga profil MariaDB mendapat opsi koneksi, pesan error, dan deteksi
  kapabilitas versi yang spesifik.
- **`build:packages`**: ikut membangun `@datapro/adapter-mariadb`.
- **Docs**: tambah `docs/adapters/MARIADB_ADAPTER.md` & `docs/architecture/SHARED_UI_PRIMITIVES.md`;
  `ADAPTERS_AND_CONNECTIONS.md` memisahkan MySQL/TiDB dan MariaDB.

## [0.25.0] - 2026-12-04

### Added
- **Google Fonts Self-Hosted (`apps/web/public/fonts`, `src/styles/index.css`, `index.html`)**:
  - **Inter** (variable 400–700) untuk seluruh UI dan **JetBrains Mono** (variable 400–600) untuk
    SQL/angka/monospace, diunduh dari Google Fonts sebagai `.woff2` subset **latin + latin-ext**
    lalu disimpan lokal (total ~174 KB) sehingga aplikasi tetap **local-first tanpa request CDN**.
  - `@font-face` + `font-display: swap` di `index.css`, token Tailwind v4 `--font-sans`/`--font-mono`
    lewat `@theme`, `preload` di `index.html`, dan `font-feature-settings` Inter (`cv02`–`cv11`).
- **Table Editor — Backend Baru (`apps/server/src/controllers/tableEditorController.ts`)**:
  Endpoint DML/DDL aman (engine SQL) yang memvalidasi kolom terhadap metadata tabel:
  - `POST /connections/:id/tables/:table/rows` — insert baris.
  - `PATCH /connections/:id/tables/:table/rows` — update berdasarkan kunci (PK).
  - `DELETE /connections/:id/tables/:table/rows` — hapus berdasarkan kunci.
  - `POST /connections/:id/tables/:table/truncate` — kosongkan tabel (wajib `confirm: true`,
    SQLite memakai `DELETE FROM`).
  - `POST /connections/:id/tables/:table/columns`, `PATCH .../columns/:column`, `DELETE .../columns/:column`
    — tambah/ubah/hapus kolom dengan pratinjau SQL dan penolakan kolom terakhir.
  - Semua mutasi dicatat ke riwayat query dan memakai `utils/sqlIdentifier` (quote per dialek,
    escape backslash MySQL) — UI tidak lagi merakit SQL sendiri.
- **Table Editor — UI Baru (`/table-editor`, `features/table-editor/`)**:
  Halaman editor baris & kolom: pemilih koneksi aktif/tabel, grid dengan badge `PK`, tipe &
  `NOT NULL`/`UNIQUE`, pengurutan kolom, pencarian `LIKE`, paginasi, dialog tambah/edit baris
  (nilai dikonversi sesuai tipe kolom), manajemen kolom, tombol kosongkan tabel, serta panel
  "SQL terakhir dijalankan".
- **Schema Diff — UI Baru (`/schema-diff`, `features/schema-diff/`)**:
  Halaman pembanding struktur dua tabel (termasuk lintas koneksi) memakai endpoint
  `POST /connections/:id/schema-diff`: ringkasan hitungan, daftar kolom ditambah/dihapus/berubah,
  selisih indeks, pratinjau DDL dengan tombol salin, dan catatan engine berbeda.
- **Saved Queries — UI Baru (`features/saved-queries/SavedQueriesDialog.tsx`)**:
  Tombol **Saved Queries** di Query Workspace membuka dialog untuk menyimpan query aktif
  (nama + tag), mencari/memuat ke editor, menjalankan langsung, dan menghapus — memakai backend
  `/api/v1/saved-queries` yang sebelumnya belum punya UI.
- **`features/backup-manager/`** (folder yang tadinya kosong) kini berisi komponen bersama
  `backupFormatters.ts` (`formatBytes`, `formatBackupTimestamp`, `describeBackup`, `shortChecksum`)
  dan `BackupVerifyBadge.tsx`, dipakai ulang oleh halaman **Backup & Restore** yang sudah ada.

### Changed
- **Navigasi & Routing**: `ROUTES` bertambah `TABLE_EDITOR` (`/table-editor`) dan `SCHEMA_DIFF`
  (`/schema-diff`) — terdaftar di router (lazy + `requireAuthSession`), Feature Sidebar
  (badge `NEW`), Command Palette, pemilih Split View, dan registry `SplitPanePageRenderer`.
- **`services/apiClient.ts`**: `delete()` kini meneruskan `body` sehingga DELETE baris Table Editor
  dapat mengirim kunci baris di body.
- **`services/dataproService.ts`**: tambah `tableEditorService`, `savedQueryService`, dan
  `schemaDiffService` beserta DTO baru di `types/api.ts`.

### Fixed
- **SQLite Adapter (`packages/adapters/sqlite/src/sqliteAdapter.ts`)**: query baca
  (`SELECT`/`PRAGMA`/`EXPLAIN`) tanpa hasil kini mengembalikan result-set kosong, bukan baris
  ringkasan DML `{ status: 'OK', rows_modified }`. Sebelumnya tabel kosong menampilkan baris palsu
  di Data Browser/Table Editor dan test truncate/delete menjadi ambigu.

## [0.24.0] - 2026-12-04

### Added
- **Lapisan Fondasi Server tahap 2: `decorators/` & `controllers/`**:
  Dua folder backend terakhir yang sebelumnya hanya berisi `.gitkeep` kini terisi modul
  produksi yang di-wire ke `bootstrap/app.ts`, dengan **32 test baru**
  (total suite: 27 file / 114 test).
- **`decorators/requestAuthDecorator.ts` — Sesi Sekali Resolusi**:
  - `app.decorateRequest('authContext', null)` + hook `onRequest` mengisi sesi
    terverifikasi ke `request.authContext`, sehingga route tidak lagi memanggil
    `getAuthenticatedContext()` berulang.
  - `hooks/authGuard.ts` dan `GET /auth/me` memakai `request.authContext` (dengan fallback
    aman bila dekorator tidak terpasang).
- **`decorators/replyEnvelopeDecorator.ts` — Envelope & Observability**:
  - `reply.ok(data, meta?)` dan `reply.fail(error)` menyeragamkan respons sukses/gagal
    (`{ success, data, meta? }` / envelope error terpusat).
  - Setiap respons memperoleh `X-Request-Id` dan `X-Response-Time` (ms).
- **`controllers/prdCompatibilityController.ts` — Endpoint Kompatibilitas PRD §14**:
  - `GET /connections/:id/query/history` — riwayat query per koneksi. **Memperbaiki
    `queryService.getHistory()` di web yang sebelumnya memanggil endpoint 404.**
  - `POST /connections/:id/query/history` — pencatatan riwayat manual dari klien.
  - `GET /connections/:id/databases/:database/metadata` — ringkasan tabel/view database.
  - `GET /connections/:id/tables/:table/columns` — kolom + penanda `primaryKey`, `indexed`,
    `unique`, dan daftar primary key.
  - `GET /connections/:id/tables/:table/rows` — paginasi (`page`/`pageSize`), pengurutan
    kolom yang tervalidasi (`sortBy`/`sortDir`), dan pencarian `LIKE` pada kolom teks;
    query dibangun dengan identifier ter-quote sesuai dialek engine.
- **`controllers/savedQueryController.ts` — Saved Queries**:
  CRUD `GET/POST /saved-queries`, `PATCH/DELETE /saved-queries/:id`, filter
  `connectionId`/`tag`/`search`, ditambah `POST /saved-queries/:id/run` yang menjalankan
  query tersimpan (timeout + pembatalan) dan otomatis mencatat ke riwayat query.
  Data disimpan di `storage/saved-queries.json`.
- **`controllers/schemaDiffController.ts` — Schema Diff & DDL Preview**:
  `POST /connections/:id/schema-diff` membandingkan dua tabel (termasuk lintas koneksi)
  dan mengembalikan kolom `added`/`removed`/`changed`, selisih indeks & foreign key,
  serta pratinjau DDL `ALTER TABLE` sesuai dialek target (PostgreSQL `ALTER COLUMN`,
  MySQL/MariaDB `MODIFY COLUMN`, SQLite ditandai perlu rebuild). DDL hanya pratinjau,
  tidak dieksekusi.
- **`utils/sqlIdentifier.ts` — Quoting Identifier SQL Terpusat**:
  `quoteIdentifier()`, `quoteQualifiedTable()`, `sqlStringLiteral()`, `buildLimitOffset()`,
  `supportsSqlIdentifiers()`; mengenali dialek backtick (MySQL/MariaDB) vs kutip ganda
  (PostgreSQL/SQLite), menolak identifier kosong/berkarakter kontrol, dan meng-escape
  backslash untuk MySQL.

### Changed
- **`services/connectionService.ts`**: `getConnectedAdapter()` kini melempar `AppError`
  terstruktur (`NOT_FOUND` untuk profil hilang, `CONFLICT` untuk koneksi belum
  dihubungkan, `VALIDATION_ERROR` untuk adapter tidak aktif) sehingga status HTTP akurat
  alih-alih 500 generik. Route lama tetap kompatibel karena masih menangkap `Error`.

## [0.23.0] - 2026-12-04

### Added
- **Lapisan Fondasi Server: `errors/`, `middleware/`, `utils/` (tahap 1 dari 2)**:
  Tiga folder backend yang sebelumnya hanya berisi `.gitkeep` kini terisi modul produksi
  yang di-wire langsung ke `bootstrap/app.ts`, beserta **39 unit/integration test baru**
  (total suite: 23 file / 82 test).
- **`errors/appError.ts` + `errors/errorNormalizer.ts` — Hierarki & Normalisasi Error**:
  - `AppError` dengan 16 kode mesin stabil (`VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`,
    `DATABASE_UNAVAILABLE`, `DATABASE_AUTH_FAILED`, `DATABASE_QUERY_FAILED`,
    `RATE_LIMITED`, `CONFIGURATION_ERROR`, dst.) + factory (`badRequest`, `unauthorized`,
    `csrfInvalid`, `conflict`, `rateLimited`, `queryFailed`, …).
  - `normalizeError()` memetakan `ZodError` menjadi 400 berisi daftar `path` + `message`
    per field, serta menerjemahkan kode driver database/errno menjadi pesan ramah pengguna:
    MySQL/MariaDB (`ER_ACCESS_DENIED_ERROR`, `ER_DUP_ENTRY`, `ER_NO_SUCH_TABLE`,
    `ER_PARSE_ERROR`), PostgreSQL SQLSTATE (`28P01`, `3D000`, `42P01`, `23505`, `42601`),
    SQLite (`SQLITE_CONSTRAINT`, `SQLITE_BUSY`, `SQLITE_CANTOPEN`), MongoDB (`11000`, `18`),
    dan errno Node (`ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND`, `EACCES`, dll.).
  - Envelope error seragam `{ success: false, code, message, details?, requestId }`;
    stack trace tidak pernah dikirim ke klien, `requestId` memudahkan korelasi log.
- **`middleware/securityHeaders.ts` — Header Keamanan Global**:
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `X-DNS-Prefetch-Control: off`, `X-Permitted-Cross-Domain-Policies: none`,
  `Permissions-Policy` (kamera/mikrofon/geolokasi/payment/USB dimatikan), dan
  `Cache-Control: no-store` + `Pragma: no-cache` untuk seluruh respons `/api/v1`.
- **`middleware/apiRateLimiter.ts` — Rate Limiter API Dua Bucket**:
  `SlidingWindowLimiter` per IP dengan bucket `default` (600/menit) dan `heavy`
  (120/menit untuk eksekusi query, baca tabel, backup/restore, export/import, `fs/browse`,
  runtime plugin). Respons `429 RATE_LIMITED` menyertakan `Retry-After`,
  `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Bucket`.
  Login tetap memakai `LoginRateLimiter` khusus; bisa dimatikan via
  `DATAPRO_RATE_LIMIT_ENABLED=false`.
- **`middleware/remoteAccessGuard.ts` — Kebijakan Remote Access (PRD §7)**:
  Server menolak start (fail-fast `CONFIGURATION_ERROR`) bila bind ke alamat non-loopback
  sementara `allowNoPassword` aktif atau password kosong. Peringatan otomatis untuk
  remote access tanpa TLS dan password plaintext. Override eksplisit:
  `DATAPRO_ALLOW_INSECURE_REMOTE=true`.
- **`utils/secretRedactor.ts` — Redaksi Kredensial Terpusat (PRD §7)**:
  Membersihkan password/token/API key, kredensial pada URI (`postgres://user:***@host`),
  query string, header `Authorization`/`Cookie`, dan blok private key PEM; `redactObject()`
  melakukan deep-redact berdasarkan nama key. Dipakai oleh normalizer error dan opsi
  `redact` logger Pino sehingga tidak ada kredensial plaintext di log.
- **`utils/delimitedSerializer.ts` — Serializer CSV/TSV RFC 4180**:
  Meng-escape delimiter, kutip ganda, dan line break di dalam sel; mendukung `nullValue`,
  newline kustom, dan representasi aman untuk `Date`, `Buffer`, serta objek bersarang.

### Changed
- **Ekspor CSV/TSV (`routes/importExport.ts`)**: kini memakai `serializeDelimited()`.
  Sebelumnya setiap sel CSV dibungkus `JSON.stringify()` (kutip ganda berlebih, `null`
  menjadi `""`) dan sel TSV tidak di-escape sehingga tab/newline merusak kolom.
- **Error handler global (`bootstrap/app.ts`)**: memakai `normalizeError()` +
  `buildErrorBody()` dengan logging terstruktur per level, menggantikan handler generik
  `REQUEST_ERROR` / `INTERNAL_SERVER_ERROR`.
- **Logger (`bootstrap/app.ts`)**: mengaktifkan `redact` (header auth/cookie + field
  `password`/`secret`/`token`/`sslKey`/`sshPassword`) dan mencatat temuan kebijakan
  remote access saat startup.

## [0.22.2] - 2026-12-04

### Changed
- **Brand Logo Pack & Favicon Transparan Tanpa Border (`BrandLogo.tsx`, `LoginPage.tsx`, `AboutPage.tsx`, `index.html`)**:
  - Mengganti seluruh aset logo DataPro menggunakan 3 varian transparan baru hasil konversi ringan & tajam (`.webp` & multi-size `.ico`):
    - **Horizontal (`datapro-logo-horizontal-light.webp` & `datapro-logo-horizontal-dark.webp`, ~10 KB)** di header sidebar `FeatureSidebar`.
    - **Stacked (`datapro-logo-light.webp` & `datapro-logo-dark.webp`, ~14.7 KB)** di halaman `LoginPage` dan `AboutPage`.
    - **Icon-Only (`datapro-icon.webp`, `datapro-icon-dark.webp` ~3.5 KB & `favicon.ico` ~6.9 KB)** untuk favicon tab browser mode terang & gelap.
  - Menghapus seluruh border/kotak pembungkus di `BrandLogo.tsx`, `LoginPage.tsx`, dan `AboutPage.tsx` agar logo langsung menyatu rapi di atas latar belakang aplikasi.

## [0.22.1] - 2026-12-04

### Fixed
- **Official `.ts` Plugin Entry (`plugins/official/erd-pro-exporter/server.ts`, `client.ts`)**:
  - Melengkapi plugin resmi `erd-pro-exporter` dengan file `server.ts` dan `client.ts` langsung di dalam folder pluginnya (tidak lagi sekadar `plugin.json`), sehingga `GET /api/v1/plugins/runtime/erd-pro-exporter/overview` dan UI sandbox `<iframe sandbox="allow-scripts">` menghasilkan diagram `erDiagram` Mermaid dari koneksi aktif.
- **Isolasi Storage Test Plugin Loader (`apps/server/src/services/pluginLoader.test.ts`)**:
  - Memperbaiki konfigurasi `buildTestConfig` agar memakai `storage.dir` sementara sehingga tes tidak menulis status trust ke `storage/plugins.json` workspace.

## [0.22.0] - 2026-12-04

### Added
- **Sandboxed Dynamic `.ts`/`.js` Plugin Loader (`pluginSecurityScanner.ts`, `pluginLoaderService.ts`, `SandboxedPluginHost.tsx`, `plugins/community/hello-db-stats/`)**:
  - Mendukung pemuatan file kode `.ts`/`.js` (`entry.server` & `entry.client`) langsung dari folder plugin (`plugins/official/<id>/` & `plugins/community/<id>/`) dengan kompilasi `esbuild` terkunci di dalam folder plugin.
  - Perlindungan anti-malware berlapis: static security scanner (`child_process`, `fs`, `process.env`, `eval`, `document.cookie`, dll.), SHA-256 `trustedHash` tamper detection, persetujuan zero-trust via `POST /api/v1/plugins/:id/trust`, eksekusi backend di `Worker` + `node:vm` (`strings: false, wasm: false`, timeout 2 detik), serta UI frontend di `<iframe sandbox="allow-scripts">` dengan jembatan RPC `postMessage`.
  - Menambahkan contoh plugin TypeScript komunitas `plugins/community/hello-db-stats/` (`plugin.json`, `server.ts`, `client.ts`, nonaktif/untrusted secara default).

### Changed
- **Media `.gitignore` & Penolakan Format `.wav` (`datapro-admin-panel/.gitignore`, `pluginMusicService.ts`, `FloatingMusicPlayer.tsx`)**:
  - Menambahkan aturan `.gitignore` untuk seluruh berkas audio/video (`*.mp3`, `*.mp4`, `*.wav`, `*.ogg`, `*.m4a`, `*.flac`, `*.webm`, `*.mkv`, `*.avi`) agar media tidak pernah masuk ke git.
  - Menolak unggahan maupun berkas `.wav` di Music Player dengan pesan wajib konversi ke `.mp3` terlebih dahulu serta menampilkan daftar `unsupportedFiles` di drawer playlist.

## [0.21.1] - 2026-12-06

### Fixed
- **MP3 Streaming 404 pada Nama File Berkoma/Petik & Drag Floating Player (`pluginMusicService.ts`, `FloatingMusicPlayer.tsx`)**:
  - Memperbaiki bug sanitasi nama file yang mengubah tanda koma (`,`), petik tunggal (`'`), dan karakter legal lain menjadi `_` sehingga permintaan `GET /api/v1/plugins/music-player/tracks/:filename` mengembalikan `404`.
  - Menggunakan `@dnd-kit/core` (`DndContext` + `useDraggable`) untuk menggeser popup window maupun ikon launcher mengambang secara mulus di desktop & mobile, serta memigrasikan playback ke `howler` (`html5: true`) dan pembacaan metadata/cover art ID3 ke `music-metadata`.

### Changed
- **Arsitektur Folder Plugin (`1 Folder = 1 Plugin`) (`pluginService.ts`, `plugins/official/`, `PluginsPage.tsx`, `docs/plugins/PLUGINS.md`)**:
  - Menata ulang struktur plugin disk agar setiap plugin memiliki foldernya sendiri (`plugins/official/<plugin-id>/plugin.json`, contoh: `plugins/official/erd-pro-exporter/plugin.json` dan `plugins/official/music-player/plugin.json` beserta `README.md` & `tracks/`).
  - Pemindai `pluginService.ts` sekarang membaca subfolder plugin (`plugin.json` / `manifest.json`) serta mengekspos field `pluginDir` di API & kartu **Plugins** (dengan fallback kompatibilitas untuk manifest `.json` tunggal).

### Added
- **Official Plugin: Floating MP3 Music Player (`plugins/official/music-player/`, `pluginMusicService.ts`, `FloatingMusicPlayer.tsx`, `musicPlayerStore.ts`)**:
  - Menambahkan plugin resmi pemutar MP3 lokal dengan ikon mengambang di seluruh halaman, window popup *draggable* yang dapat ditutup tanpa menjeda lagu, kontrol Play/Pause, Next/Prev, Shuffle, Repeat, Volume, Seek bar, Playlist & Upload `.mp3`, streaming HTTP `206 Partial Content` (`Range`), serta pemulihan otomatis posisi detik & status pemutaran setelah halaman di-refresh.
- **Server-Side Excel `.xlsx` Import, Preview & Export (`routes/importExport.ts`, `ImportExportPage.tsx`)**:
  - Memindahkan pemrosesan `.xlsx` multi-sheet dan pratinjau `.xlsx`/`.xls` (`POST /api/v1/import/preview`) sepenuhnya ke server Fastify sehingga seluruh format (`.sql`, `.xlsx`, `.csv`, `.tsv`, `.json`, `.xml`) diproses di backend.

## [0.21.0] - 2026-12-06

### Fixed
- **Responsive Mobile Toolbar Layout (`StructurePage.tsx`, `QueryEditorPage.tsx`, `ExplorerPage.tsx`, `DataBrowserPage.tsx`, `UsersPage.tsx`, `ConnectionsPage.tsx`)**:
  - Memperbaiki bentrok/tumpang-tindih antara dropdown `CustomSelect` dan tombol aksi di layar mobile dengan mengganti `flex-wrap` + `flex-1 min-w-0` yang menyempit menjadi tata letak vertikal terstruktur (`flex-col lg:flex-row`) di viewport sempit.

### Added
- **Query Execution Timeout & Cancellation (`queryCancellationService.ts`, `connections.ts`, `QueryEditorPage.tsx`)**:
  - Menambahkan parameter `timeoutMs` & `queryId` pada `POST /api/v1/connections/:id/query` serta endpoint `POST /api/v1/connections/:id/query/cancel` (`KILL QUERY` / `pg_cancel_backend` / abort lokal).
  - Menambahkan pemilih Timeout (`10d`, `30d`, `60d`, `Tanpa Batas`) dan tombol **Batal** saat eksekusi kueri berlangsung.
- **Server-Side Import/Export (`importExport.ts`, `ImportExportPage.tsx`)**:
  - Menambahkan endpoint `POST /api/v1/export` (SQL/CSV/TSV/JSON/XML) dan `POST /api/v1/import` (hingga 10.000 baris) pada server Fastify.
- **WebSocket Live Monitoring (`monitoringWs.ts`, `MonitoringPage.tsx`, `vite.config.ts`)**:
  - Menambahkan kanal WebSocket terautentikasi `GET /ws/monitoring` menggunakan `@fastify/websocket`, dengan fallback otomatis ke SSE `EventSource`.
- **Playwright E2E, Integration Tests, Dokumentasi & Packaging (`playwright.config.ts`, `tests/`, `docs/`, `scripts/start-prod.sh`, `Dockerfile`, `docker-compose.yml`)**:
  - Melengkapi seluruh dokumentasi di `docs/` (`api`, `adapters`, `security`, `plugins`, `roadmap`), skrip produksi, konfigurasi Docker, serta tes E2E & integrasi.

## [0.20.0] - 2026-12-04

### Added
- **Excel `.xlsx` Export & Tabular Import Preview + Column Validation (`ImportExportPage.tsx`)**:
  - Ekspor real `.xlsx` multi-sheet via paket `xlsx` (menggantikan XML `.xls` lama) serta dukungan impor `.xlsx`, `.xls`, `.csv`, `.tsv`, `.json`, dan `.sql`.
  - Menambahkan pratinjau 5 baris pertama, validasi kecocokan kolom terhadap tabel tujuan secara live, dan eksekusi batch terukur (100 baris/batch).
- **Dialek `sql-formatter` & Dynamic Plugin Loader (`QueryEditorPage.tsx`, `pluginService.ts`, `PluginsPage.tsx`)**:
  - Menggunakan `sql-formatter` dengan dialek engine aktif (`mysql`, `mariadb`, `postgresql`, `sqlite`) untuk merapikan kueri SQL.
  - Menambahkan pemindaian manifest plugin disk di `plugins/official/*.json` (`plugins/official/erd-pro-exporter.json`) dan `plugins/community/*.json`, serta tombol **Impor JSON** di `PluginsPage.tsx`.
- **SSH Tunnel (`ssh2`) & Custom SSL Certificate (`ConnectionsPage.tsx`, `sshTunnelService.ts`, `connectionService.ts`, adapters)**:
  - Menambahkan `sshTunnelService.ts` untuk meneruskan port lokal TCP melalui bastion SSH (`password` atau `privateKey` PEM terenkripsi).
  - Menambahkan dukungan `ca`, `cert`, `key`, dan `rejectUnauthorized` di seluruh adapter jaringan (`mysql`, `mariadb`, `postgresql`, `mongodb`, `redis`) beserta UI konfigurasi lanjutan di `ConnectionsPage.tsx`.

## [0.19.0] - 2026-12-04

### Added
- **Create Table & Foreign Key Management UI (`StructurePage.tsx`)**:
  - Menambahkan modal **Buat Tabel Baru** (`CREATE TABLE`) dengan editor kolom dinamis (`Primary Key`, `Auto Increment` sesuai dialek SQLite/MySQL/PostgreSQL, dan tipe data).
  - Menambahkan manajemen **Add / Drop Foreign Key** (`ALTER TABLE ADD/DROP CONSTRAINT`) di tab **Relasi / FK** untuk MySQL/MariaDB dan PostgreSQL.
- **Stored Procedures, Functions & Triggers Inspector (`ExplorerPage.tsx` & `schemaExtrasService.ts`)**:
  - Menambahkan endpoint `GET /api/v1/connections/:id/routines` dan tab **Procedures & Triggers** di `ExplorerPage.tsx` untuk memeriksa definisi `PROCEDURE`, `FUNCTION`, dan `TRIGGER` (MySQL/MariaDB, PostgreSQL, SQLite triggers).
- **Create & Drop Database UI (`ExplorerPage.tsx` & `schemaExtrasService.ts`)**:
  - Menambahkan endpoint `POST /api/v1/connections/:id/databases` dan `DELETE /api/v1/connections/:id/databases/:dbName` (dengan proteksi database sistem) beserta modal **Buat DB** dan konfirmasi **Hapus DB** di `ExplorerPage.tsx`.

## [0.18.0] - 2026-12-04

### Added
- **3 Fitur Lanjutan Batch 2 (Lengkap)**:
  1. **User & Privileges Engine-Native (`UsersPage.tsx` & `dbUserService.ts`)**: Menambahkan endpoint `PATCH /api/v1/db-users/privileges` dan modal **Hak Akses** untuk memperbarui `GRANT/REVOKE` (MySQL/MariaDB), `ALTER ROLE/GRANT` (PostgreSQL), `updateUser` (MongoDB), dan `ACL SETUSER` (Redis).
  2. **Bulk Export XML/Excel + CSV/JSON Import + Engine-Native Backup (`ImportExportPage.tsx`, `BackupPage.tsx`, `backupService.ts`)**: Menambahkan format ekspor **XML (`.xml`)** & **Excel Multi-Sheet Workbook (`.xls`)**, tombol Pilih Semua/Kosongkan tabel, impor langsung **`.csv`/`.tsv`/`.json`** ke tabel tujuan, serta endpoint `GET /api/v1/backup/capabilities` & mode dump native (`mysqldump`/`pg_dump`/`mongodump`).
  3. **Diagram ERD & Visual Query Builder (`StructurePage.tsx` & `QueryEditorPage.tsx`)**: Menambahkan tab **Diagram ERD** (kartu tabel + garis relasi FK SVG otomatis) di `StructurePage` dan panel **Visual Query Builder** (tabel, filter WHERE, ORDER BY, LIMIT, pemilihan kolom) di `QueryEditorPage`.

## [0.17.0] - 2026-12-04

### Added
- **phpMyAdmin-Inspired Server Collation, Charset & Server Info Panel**:
  - Added `CollationService` (`apps/server/src/services/collationService.ts`) and endpoints `GET /api/v1/connections/:id/collations` & `PUT /api/v1/connections/:id/collation` supporting MySQL/MariaDB (`SHOW CHARACTER SET`, `information_schema.COLLATIONS`, `SET NAMES ... COLLATE`), PostgreSQL (`pg_collation`, `pg_encoding_to_char`), SQLite (`PRAGMA encoding` + `BINARY`/`NOCASE`/`RTRIM`), and MongoDB/Redis UTF-8 info.
  - Added **Server Saat Ini & Penyortiran Koneksi** card and **Set Karakter dan Kolase** modal (grouped by charset with `bawaan` badge & live search filter) on `DashboardPage.tsx`.
- **Real-Time Device, Node/V8 Runtime, Storage, RAM & CPU Telemetry**:
  - Extended `MonitoringService` (`/api/v1/monitoring` & `/api/v1/monitoring/stream` SSE) with `device` (hostname, OS, arch, CPU model/cores, load average), `runtime` (Node.js, V8, PID, heap used/total, RSS, uptime), and `storage` (disk total/used/free via `fs.statfsSync` + DataPro `storage/`, `backups/`, `sqlite/` byte usage).
  - Displayed live telemetry cards on both `DashboardPage.tsx` (via SSE) and `MonitoringPage.tsx`.
- **3 Fitur Lanjutan**:
  1. **DDL Lanjutan (`StructurePage.tsx`)**: Added `RENAME COLUMN`, `DROP COLUMN`, `CREATE [UNIQUE] INDEX`, `DROP INDEX`, and `DROP TABLE` across SQL dialects with confirmation dialogs.
  2. **Sinkronisasi Query History ke Server (`QueryHistoryService`)**: Persists query executions automatically in `storage/query-history.json` (`GET/DELETE /api/v1/query-history`) and syncs into `QueryEditorPage.tsx` and `DashboardPage.tsx`.
  3. **Scheduled Backups (`BackupPage.tsx` & `backupService.ts`)**: Added `/api/v1/backup/schedules` (`hourly`, `every6h`, `daily`, `weekly`), background scheduler timer in `app.ts`, toggle active, Run Now, and Delete schedule.

## [0.16.1] - 2026-12-04

### Added & Improved
- **Real-Time Monitoring Stream (`GET /api/v1/monitoring/stream` via SSE)**:
  - Added Server-Sent Events (SSE) endpoint streaming live CPU %, RSS memory, active DB sessions, and operational logs on a configurable interval (`1s`–`5s`, default `1.5s`).
  - Updated `MonitoringPage.tsx` with `EventSource` live streaming, `LIVE SSE` / `Dijeda` status pill, Pause/Resume toggle, interval selector, real-time inline SVG sparkline charts for CPU & Memory RSS (last 30 samples), and working log clearing (`DELETE /api/v1/monitoring/logs`).
- **Persistent Desktop Sidebar & Navigation State (`localStorage`)**:
  - Updated `useSidebarStore` (`datapro.sidebar.v2`) to persist `desktopLeftOpen` and `desktopRightOpen` in `localStorage` and automatically restore both drawers in desktop mode across browser refreshes (`syncViewportDefaults` & `onRehydrateStorage`), without leaving mobile overlays stuck open on small viewports.
  - Added `apps/web/src/stores/sidebarStore.test.ts`.

## [0.16.0] - 2026-12-04

### Added
- **Backup & Restore API & UI (`/api/v1/backup`)**:
  - Added `BackupService` (`apps/server/src/services/backupService.ts`) & `routes/backup.ts` supporting snapshot creation (`Full Database` or `Selected Tables`), SHA-256 checksum verification, restore execution, `.json` download, and deletion under `storage/backups/` & `storage/backups.json`.
  - Wired `BackupPage.tsx` with target connection/database/scope/table selection, storage summary, download, restore confirmation, and delete confirmation.
- **Monitoring API & UI (`/api/v1/monitoring`)**:
  - Added `MonitoringService` (`apps/server/src/services/monitoringService.ts`) & `routes/monitoring.ts` exposing OS/Node CPU & RAM usage, uptime, per-engine active session inspection (`pg_stat_activity`, `SHOW PROCESSLIST`, Redis `CLIENT LIST`, MongoDB/SQLite active handles), and an operational event/error log ring buffer.
  - Wired `MonitoringPage.tsx` with live metrics cards, Active Sessions table, and Event & Error Logs tab.
- **Database Engine User Management API & UI (`/api/v1/db-users`)**:
  - Added `DbUserService` (`apps/server/src/services/dbUserService.ts`) & `routes/dbUsers.ts` supporting `LIST`, `CREATE`, and `DROP` operations for PostgreSQL roles, MySQL/MariaDB users, MongoDB users, and Redis ACL users (while keeping panel login strictly single-user local admin, and returning an informative `supported: false` message for file-based SQLite).
  - Wired `UsersPage.tsx` with engine user table, Create User modal, and Delete User confirmation.
- **Plugin Registry API & UI (`/api/v1/plugins`)**:
  - Added `PluginService` (`apps/server/src/services/pluginService.ts`) & `routes/plugins.ts` persisting built-in & custom plugin manifests to `storage/plugins.json`.
  - Wired `PluginsPage.tsx` with enable/disable toggles and custom plugin registration/deletion.
- **Environment & Package Prerequisites Documentation**:
  - Added [`docs/development/ENVIRONMENT.md`](./docs/development/ENVIRONMENT.md) covering `pkg` (Termux Android), `apt` (Ubuntu/Debian), `dnf`, `pacman`, `brew`, `winget`, and Docker Compose.
  - Added backend integration tests in `apps/server/src/routes/modules.test.ts` and synced `AboutPage.tsx` & `/api/v1/system/info` to `v0.16.0`.

## [0.15.0] - 2026-12-04

### Added
- **PostgreSQL, MongoDB, and Redis Database Adapters (Full Engine Coverage)**:
  - **PostgreSQL (`@datapro/adapter-postgresql`)**: Built `packages/adapters/postgresql` using `pg` (`Pool` per `(connectionId, database)`), supporting local & cloud PostgreSQL (Supabase, Neon, RDS, port `5432`, TLS/SSL), `pg_database` listing, multi-schema `information_schema.tables`, columns/constraints/indexes/foreign keys/size inspection, and query execution with `BigInt`/`BYTEA`/`Date`/JSON normalization.
  - **MongoDB (`@datapro/adapter-mongodb`)**: Built `packages/adapters/mongodb` using `mongodb` (`MongoClient`), supporting local (`mongodb://127.0.0.1:27017`) and Atlas SRV (`mongodb+srv://...`, TLS) connections, `listDatabases`, collection discovery, inferred document schema + `collStats` + indexes, JSON MQL execution (`find`, `aggregate`, `insertOne`, `insertMany`, `updateOne`/`updateMany`, `deleteOne`/`deleteMany`, `count`, `createCollection`/`dropCollection`, raw `command`), and `SELECT * FROM <collection>` browsing fallback.
  - **Redis (`@datapro/adapter-redis`)**: Built `packages/adapters/redis` using `ioredis`, supporting local Redis (`127.0.0.1:6379`), ACL username/password, logical DB `db0`–`db15`, TLS/SSL (Upstash/Redis Cloud), `SCAN`-based keyspace discovery, `DBSIZE` + `INFO memory` metadata, Redis CLI execution (`PING`, `GET`, `SET`, `KEYS`, `SCAN`, `HGETALL`, `LRANGE`, `DEL`, `INFO`, etc.), and `SELECT * FROM "all_keys"` browsing fallback.
  - **Full Frontend Integration**: Added `mongodb` and `redis` to `connectionSchema`, `connectionStore`, `ConnectionsPage`, `DatabaseSidebar` (`MG` / `RD` badges, MQL/Redis quick queries, PostgreSQL `SERIAL PRIMARY KEY` support), `ExplorerPage`, `DataBrowserPage` (live MongoDB document CRUD & Redis `SET`/`DEL`), and `QueryEditorPage`.
  - Added unit tests for all three new adapters (`postgresqlAdapter.test.ts`, `mongodbAdapter.test.ts`, `redisAdapter.test.ts`) and schema tests.

## [0.14.0] - 2026-12-04

### Added
- **MySQL / MariaDB / TiDB Adapter (`@datapro/adapter-mysql`)**:
  - Built `packages/adapters/mysql` powered by pure-JS `mysql2/promise` (Termux & cross-platform friendly) supporting MySQL, MariaDB, and TiDB / TiDB Cloud (port `4000` with TLS/SSL `minVersion: 'TLSv1.2'` when `ssl: true`).
  - Implemented connection pooling, `SHOW DATABASES` (filtering internal schemas by default if user databases exist), `SHOW FULL TABLES`, full `information_schema` + `SHOW INDEX` metadata inspection (columns, keys, indexes, foreign keys, data/index size label), and multi-statement SQL execution with `USE <db>`, `affectedRows`, and `BigInt`/`Buffer`/`Date` normalization.
  - Wired `MysqlAdapter` into `ConnectionService` (`mysql` & `mariadb` engines, default port `3306`) and updated `/api/v1/connections/:id/tables` & `/tables/:table` routes to accept optional `?database=` query parameter.
  - Added unit tests in `packages/adapters/mysql/src/mysqlAdapter.test.ts`.
- **Multi-Database Navigation & MySQL Dialect Support on Frontend**:
  - Added `quoteSqlId` helper (`\`...\`` backticks for `mysql`/`mariadb`, `"..."` for `sqlite`/`postgresql`) across `DatabaseSidebar`, `DataBrowserPage`, `ExplorerPage`, `StructurePage`, `QueryEditorPage`, and `ImportExportPage`.
  - Updated `sidebarStore` (`tablesByDatabase`, `selectedDatabaseName`), `DatabaseSidebar` (lazy per-database table fetching + `AUTO_INCREMENT` & `VARCHAR(255)` in Create Table modal), and all SQL pages with a **Database selector** whenever a connection exposes multiple databases.
  - Added TiDB Cloud (port `4000` + TLS/SSL) helper description on the SSL toggle in `ConnectionsPage`.

## [0.13.1] - 2026-12-04

### Added & Fixed
- **Sidebar Three-Dot (`⋮`) Quick Action Menus & Create Table Modal**:
  - Added three-dot (`MoreVertical`) action menus directly on **Connection**, **Database (`main`)**, and **Table/View** nodes in `DatabaseSidebar.tsx`.
  - Database actions: *Buka Database (Explorer)*, *Tambah Tabel Baru* (built-in `CREATE TABLE` modal with columns, `PRIMARY KEY`, `AUTOINCREMENT`, `NOT NULL`), *Query Database*, *Import / Export Database*, and *Segarkan Daftar Tabel*.
  - Table/View actions: *Buka Data Tabel* (auto-navigates to Data Browser), *Buka di Split Panel 2*, *Kelola Struktur*, *Inspeksi Metadata*, *Query SELECT \* Baru*, *Arsipkan / Ekspor*, *Salin Nama Tabel*, and *Hapus Tabel / View* (`DROP TABLE/VIEW` with confirmation).
  - Connection actions: *Tambah Tabel Baru*, *Segarkan Daftar Tabel*, *Buka Query Workspace*, *Hubungkan / Putuskan Koneksi*, and *Kelola di Connections*.
- **UI Overflow & Narrow-Viewport Layout Fixes**:
  - Added `min-w-0` and `overflow-x-hidden` to the center workspace & `<main>` container in `AppShell.tsx`.
  - Converted rigid single-line toolbars to `flex-wrap` with responsive `min-w-[160px]` controls across `DataBrowserPage`, `ExplorerPage`, `StructurePage`, `QueryEditorPage`, `ConnectionsPage`, `ImportExportPage`, and `TopHeader` so controls wrap cleanly instead of clipping when both sidebars are open.

## [0.13.0] - 2026-12-04

### Changed & Removed
- **Zero Dummy Data & Live SQLite Workspace Integration**:
  - Removed all mock/dummy datasets (`mockDatabaseTree.ts`, `mockMetadata.ts`, `mockNoSqlData.ts`, `MongoDocumentViewer.tsx`, `RedisKeyBrowser.tsx`) and hardcoded sample data in `DashboardPage`, `DatabaseSidebar`, `CommandPalette`, `ExplorerPage`, `StructurePage`, `DataBrowserPage`, `QueryEditorPage`, `ImportExportPage`, `BackupPage`, `MonitoringPage`, `UsersPage`, and `PluginsPage`.
  - Wired `DatabaseSidebar`, `CommandPalette`, `DashboardPage`, `ExplorerPage`, `StructurePage` (`ALTER TABLE ADD COLUMN`), `DataBrowserPage` (live `SELECT`/`INSERT`/`UPDATE`/`DELETE`), `QueryEditorPage` (live SQL execution + real history), and `ImportExportPage` (live SQL/CSV/JSON/TSV export & `.sql` import) directly to the real backend `/api/v1/connections*` endpoints.
  - Modules without backend endpoints yet (`Backup`, `Monitoring`, `Users`, `Plugins`, `MongoDB`, `Redis`) now display honest empty states and backend connection status.

## [0.12.0] - 2026-12-04

### Added
- **Database Contracts, Credential Vault & SQLite Adapter**:
  - Implemented `@datapro/contracts` (`packages/contracts/src/index.ts`) defining the unified `DatabaseAdapter` interface and metadata/query DTOs.
  - Added AES-256-GCM credential vault (`packages/security/src/credential-vault/credentialVault.ts`) deriving encryption key from `blowfishSecret`.
  - Implemented `@datapro/adapter-sqlite` (`packages/adapters/sqlite/src/sqliteAdapter.ts`) powered by `sql.js` with file persistence on write queries, `PRAGMA` metadata inspection, and `createSqliteDatabaseFile` helper.
  - Added `ConnectionService` (`storage/connections.json`) and Fastify routes `/api/v1/connections*` + `/api/v1/fs/browse` & `/api/v1/fs/sqlite-create`.
  - Added `SqliteFileBrowserModal.tsx` and wired `useConnectionStore` + `ConnectionsPage.tsx` directly to the backend API (supporting browsing local `.sqlite`/`.db` files, creating new/sample SQLite files, testing, connecting, and disconnecting).
  - Added unit/integration tests in `packages/adapters/sqlite/src/sqliteAdapter.test.ts` and `apps/server/src/routes/connections.test.ts`, plus `docs/architecture/ADAPTERS_AND_CONNECTIONS.md`.

## [0.11.0] - 2026-12-04

### Added
- **Runtime Settings (`Setelan`) & Display Name Personalization**:
  - Added backend `/api/v1/settings` (`GET` & `PUT`, protected by `createAuthPreHandler` + CSRF) backed by `storage/settings.json` (`apps/server/src/services/settingsService.ts`).
  - Added `useSettingsStore` (`apps/web/src/stores/settingsStore.ts`) and upgraded `SettingsPage.tsx` with customizable **Nama Panggilan (`displayName`)** (replaces `"Local Admin (root)"` / `"root"` in Dashboard greeting and sidebar profile), **Nama Workspace (`workspaceTitle`)**, **Mode Padat (Compact)**, **Metrik Eksekusi Query**, **Baris Default Data Browser**, **Query Timeout**, **Maksimum Hasil Query**, **Konfirmasi Operasi Destruktif**, and read-only server config status cards.
  - Added optional `"storage": { "dir": "./storage" }` section to `datapro.config.example.json` / `runtimeConfigSchema` and auto-bootstrap of missing `datapro.config.json` on first run (never overwriting an existing config).
  - Excluded `datapro.config.json` and `storage/*.json` from `.gitignore` and release `.zip` packages so user secrets/configs are never overwritten on updates.

### Fixed
- **Input Focus Styling in Dark Mode**:
  - Removed `focus:bg-white` across all `<input>`, `<textarea>`, and `<CustomSelect>` controls (`SettingsPage`, `ConnectionsPage`, `DataBrowserPage`, `ExplorerPage`, `StructurePage`, `UsersPage`, `LoginPage`, `DatabaseSidebar`, `MongoDocumentViewer`, `RedisKeyBrowser`, `CustomSelect`) so focus highlights ONLY the border (`focus:border-neutral-950 dark:focus:border-white`) without turning fields into unreadable solid white blocks.

## [0.10.1] - 2026-12-04

### Changed
- **Unified `npm run dev` & Login Retry UX**:
  - Updated root `npm run dev` script to start both `@datapro/web` (Vite `5173`) and `@datapro/server` (Fastify `8080`) concurrently so Vite's `/api` proxy never hits `ECONNREFUSED 127.0.0.1:8080` when running `npm run dev`.
  - Kept `npm run dev:web` and `npm run dev:server` available for standalone execution.
  - Added a **"Coba lagi"** reconnect button on `LoginPage.tsx` when backend startup is still completing.
  - Updated `README.md` and `docs/architecture/AUTH_BACKEND.md`.

## [0.10.0] - 2026-12-04

### Added
- **Backend Single-Admin Local Auth (`@datapro/security` + `apps/server`)**:
  - Added root `datapro.config.json` & `datapro.config.example.json` supporting 64-character `blowfishSecret`, `username` (default `root`), `password`, `encryptedPassword` (`scrypt` vs plain-text comparison), `allowNoPassword` (without-password toggle), and `sessionTtlSeconds`.
  - Implemented `@datapro/security` modules: `passwordHash.ts` (`scrypt` + `timingSafeEqual` + 64-char `generateBlowfishSecret`), `sessionToken.ts` (HMAC-SHA256 stateless session cookies), `csrfToken.ts`, and `loginRateLimiter.ts`.
  - Implemented Fastify auth routes (`GET /api/v1/auth/me`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`), `createAuthPreHandler` (`apps/server/src/hooks/authGuard.ts`), protected `GET /api/v1/system/info`, and runtime config loader (`apps/server/src/config/authConfig.ts`).
  - Added CLI scripts `npm run generate:password` (`generate-password` alias) and `npm run generate:secret`, plus `npm run dev:all` to launch web + server concurrently.
  - Wired frontend `LoginPage.tsx`, `authStore.ts`, `loginSchema.ts`, `router/index.tsx`, `FeatureSidebar.tsx`, and `CommandPalette.tsx` to real `/api/v1/auth/*` endpoints and policy detection.
  - Added unit/integration tests in `packages/security/src/security.test.ts` and `apps/server/src/routes/auth.test.ts`, plus `docs/architecture/AUTH_BACKEND.md`.

## [0.9.1] - 2026-12-04

### Changed
- **Split Screen Desktop Gating, Minimum Pane Size & Boundary Toast Alerts**:
  - Disabled Split Screen rendering, header switcher (`TopHeader.tsx`), `CommandPalette.tsx` split actions, `DatabaseSidebar.tsx` split context item, and `AppShell.tsx` workspace context menu split options on mobile viewports (`< 1024px`), activating automatically when using desktop mode (`useIsDesktop()`).
  - Enforced pixel-aware minimum dimensions on Split Screen panes in `AppShell.tsx` (`340px` min width for horizontal split, `220px` min height for vertical split, dynamically bounded via `ResizeObserver` so narrow desktop containers never overflow or break UI).
  - Added custom in-app toast notifications (`useToastStore`) triggered once per boundary hit when panel resizing reaches its minimum or maximum limit across Split Screen divider (`AppShell.tsx`), Query Editor split pane (`ResizableSplitPane.tsx`), and desktop sidebars (`DatabaseSidebar.tsx`, `FeatureSidebar.tsx`).
  - Updated `docs/architecture/WORKSPACE_UX.md`.

## [0.9.0] - 2026-12-04

### Added
- **Frontend Readiness & API Integration Layer (Part B Complete)**:
  - Added typed REST contracts in `apps/web/src/types/api.ts` matching PRD Section 14 (`/api/v1/*`).
  - Added centralized HTTP client (`apps/web/src/services/apiClient.ts`) with `credentials: 'include'`, `X-CSRF-Token` mutation header, `AbortController` timeout, `ApiClientError` normalization, and `401 Unauthorized` handler registered in `App.tsx`.
  - Added `dataproService.ts` and `queryKeys.ts` for TanStack Query integration.
  - Added safe `localStorage` persistence (`persistStorage.ts`) across `authStore.ts`, `themeStore.ts`, `sidebarStore.ts`, `splitViewStore.ts`, `connectionStore.ts`, and `queryWorkspaceStore.ts`.
  - Added `lazyRouteComponent` code-splitting and `requireAuthSession` (`beforeLoad`) route guard in `router/index.tsx` + `<Suspense>` fallback in `RootLayout.tsx`.
  - Added Vitest unit tests (`loginSchema.test.ts`, `connectionSchema.test.ts`, `apiClient.test.ts`, `splitViewStore.test.ts`, `authStore.test.ts`).
  - Added `docs/architecture/FRONTEND_SERVICES.md` and updated `docs/architecture/ROUTING.md`.

### Removed
- Removed `.gitkeep` placeholders from `apps/web/src/{types,services}/` and `apps/web/src/features/query-workspace/`.

## [0.8.1] - 2026-12-04

### Changed
- **MT Manager-Style Split Screen Selection & Action Picker**:
  - Removed the `<CustomSelect>` dropdown from Split Panel 2 and replaced it with active-pane selection (`activePane: 1 | 2` in `useSplitViewStore`) plus `SplitPagePickerModal.tsx` (visual action grid modal).
  - Added MT Manager-style visual focus feedback on the active split panel: outer drop shadow in light mode, outer white/silver glow in dark mode, and recessed opacity on the unselected panel.
  - Updated `FeatureSidebar.tsx`, `CommandPalette.tsx`, `DatabaseSidebar.tsx`, and `AppShell.tsx` context menus to route page selections directly to whichever panel (`Panel 1` or `Panel 2`) is currently selected.
  - Updated `docs/architecture/WORKSPACE_UX.md`.

## [0.8.0] - 2026-12-04

### Added
- **Split Screen Workspace (`single` | `horizontal` | `vertical`)**:
  - Added `useSplitViewStore` (`apps/web/src/stores/splitViewStore.ts`) supporting side-by-side (`Kiri & Kanan`) and stacked (`Atas & Bawah`) dual-page workspace layouts with resizable divider ratio (`25%–75%`, double-click reset).
  - Added `SplitPaneEmbedContext` (`SplitPaneContext.tsx`) and lazy-loaded `SplitPanePageRenderer.tsx` so any of the 13 app pages can run independently inside Panel 2 without duplicating sidebars or headers.
  - Added Split Screen mode switcher in `TopHeader.tsx`, Pane 2 page selector (`CustomSelect`), Swap Panes button, orientation toggle, and close button in `AppShell.tsx`.
  - Added Split Screen actions to `CommandPalette.tsx`, `AppShell.tsx` Workspace Context Menu, and `DatabaseSidebar.tsx` ("Buka di Split Panel 2").
- Updated `docs/architecture/WORKSPACE_UX.md`.

## [0.7.1] - 2026-12-04

### Added
- **Mobile Long-Press Context Menu & Global Non-Selectable UI**:
  - Disabled accidental text selection (`user-select: none`, `-webkit-touch-callout: none`) globally in `styles/index.css` while explicitly preserving selection inside `input`, `textarea`, `[contenteditable="true"]`, CodeMirror (`.cm-editor`), `<pre>`, and `.select-text` zones.
  - Added `apps/web/src/hooks/useLongPressContext.ts` to unify desktop right-click and mobile touch long-press (~420–440ms with >10px scroll cancellation and subtle haptic vibration).
  - Enabled long-press + right-click custom context menus across `DatabaseSidebar.tsx`, `DataBrowserPage.tsx`, `MongoDocumentViewer.tsx`, `RedisKeyBrowser.tsx`, and a global Workspace Quick Context Menu fallback in `AppShell.tsx`.
  - Updated `CustomContextMenu.tsx` outside-dismiss listener to `pointerdown` for instant touch dismissal on mobile.

## [0.7.0] - 2026-12-04

### Added
- **Command Palette (`Ctrl/Cmd + K`) & Keyboard Shortcuts**:
  - Added `CommandPalette.tsx` (`useCommandPaletteStore`) searchable across all 14 pages, SQL tables, MongoDB collections, Redis keys, and quick actions, plus a header search trigger in `TopHeader.tsx`.
  - Added `KeyboardShortcutsModal.tsx` (`Shift + ?`) and global shortcuts (`Ctrl/Cmd + B` left sidebar, `Ctrl/Cmd + \` right sidebar, `Ctrl/Cmd + Enter` run active SQL tab).
- **Custom Context Menus (`CustomContextMenu.tsx`)**:
  - Portal-based custom right-click menu integrated into `DatabaseSidebar.tsx` (browse data, inspect metadata, open structure, open query, copy object name) and `DataBrowserPage.tsx` SQL grid (edit row, inspect JSON, filter by cell value, copy cell/row, delete row).
- **Resizable Split Panes & Sidebars**:
  - Added `ResizableSplitPane.tsx` in `QueryEditorPage.tsx` for dragging vertical height between the CodeMirror SQL editor and result/history panel.
  - Added desktop edge drag-resize handles (`leftWidth` / `rightWidth`) to `DatabaseSidebar.tsx` and `FeatureSidebar.tsx` with double-click reset.
- **NoSQL Document Viewer & Redis Key Browser (`features/document-viewer/`)**:
  - Added `MongoDocumentViewer.tsx` (pretty/compact JSON, filter query, insert/edit/delete JSON documents) and `RedisKeyBrowser.tsx` (key type filter, TTL editor, value inspector/editor, add/delete keys) plus MongoDB & Redis nodes in `mockDatabaseTree.ts`.
  - Integrated engine mode switching (`SQL`, `MongoDB`, `Redis`) in `DataBrowserPage.tsx` and `ExplorerPage.tsx`.
- Added `docs/architecture/WORKSPACE_UX.md`.

## [0.6.0] - 2026-12-04

### Added
- Completed full-custom interactive implementations for all 8 remaining pages:
  - **Structure Manager (`/structure`)**: Create table, add/drop columns, `@dnd-kit` drag-and-drop column reordering, indexes, and foreign key views.
  - **Users & Permissions (`/users`)**: Database user list (TanStack Table v9), interactive privilege matrix (`CustomCheckbox`), add/drop user modals.
  - **Import & Export (`/import-export`)**: Export wizard (`SQL`, `CSV`, `JSON`, `TSV`), table multi-select, progress bar, and drag-and-drop import zone with format validation.
  - **Backup & Restore (`/backup`)**: Create backup, checksum verification, restore `ConfirmDialog`, and scheduled backup settings.
  - **Monitoring (`/monitoring`)**: CPU/memory/session metrics, active sessions with terminate `ConfirmDialog`, and severity-filtered error logs.
  - **Plugins (`/plugins`)**: Installed & directory tabs, compatibility/permission badges, enable/disable switches, and explicit permission approval install dialog.
  - **Settings (`/settings`)**: Live device/dark/light theme selector (`useThemeStore`), query timeout & row limits, storage path, and PRD Section 7 security toggles.
  - **About (`/about`)**: DataPro Community Edition metadata, architecture overview, and P0/P1/P2 database support matrix.

### Removed
- Removed temporary `SimplePageView.tsx` placeholder wrapper now that all 14 pages have full implementations.

## [0.5.0] - 2026-12-04

### Added
- Installed `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` for accessible drag-and-drop interactions.
- Added drag-and-drop tab reordering (`SortableQueryTab`) to **Query Workspace (`/query`)** and upgraded its query result grid to `@tanstack/react-table` v9 with client-side sorting.
- Upgraded **Data Browser (`/data-browser`)** to `@tanstack/react-table` v9 (`columnOrderingFeature`, `rowSortingFeature`, `rowPaginationFeature`, `rowSelectionFeature`) with `@dnd-kit` drag-and-drop column reordering and a **Reset Kolom** action.
- Added `docs/architecture/DND_AND_TABLES.md` and updated `README.md`.

## [0.4.0] - 2026-12-04

### Added
- Installed `@codemirror/lang-sql` for SQL syntax highlighting and schema autocomplete inside CodeMirror 6.
- Built full-custom UI primitives with zero native `<select>`, `<input type="checkbox">`, or browser `confirm`/`alert` dialogs:
  - `CustomSelect`, `CustomCheckbox`, `CustomSwitch`, `CustomTabs`, `CustomModal`, `ConfirmDialog`, and `CustomToastViewport` (`useToastStore`).
- Implemented 4 detailed, interactive feature pages:
  - **Connection Manager (`/connections`)**: Search, group tabs, engine filter, create/edit connection modal with Zod validation, simulated connection test & latency, connect/disconnect toggle, SSL switch, and destructive delete confirmation.
  - **Database Explorer (`/explorer`)**: Table selector, metadata overview strip, TanStack Table v9 columns & indexes views, foreign keys view, and copyable SQL DDL preview.
  - **Query Workspace (`/query`)**: Multi-tab CodeMirror SQL editor (`PostgreSQL`/`MySQL`/`SQLite` dialects), presets, SQL formatter, destructive query confirmation, result grid, CSV/JSON export, and query history.
  - **Data Browser (`/data-browser`)**: Table selector, column/operator filtering, sorting, custom pagination, multi-row selection with bulk delete, insert/edit modals, and JSON Document Viewer.
- Added `docs/architecture/CUSTOM_UI.md` and updated `README.md`.

## [0.3.0] - 2026-12-04

### Added
- Created reusable `SimplePageView` component (`apps/web/src/components/common/SimplePageView.tsx`) built on `AppShell`.
- Implemented all 12 remaining feature pages in their dedicated `apps/web/src/pages/*/` directories:
  - `ConnectionsPage` (`/connections`)
  - `ExplorerPage` (`/explorer`)
  - `QueryEditorPage` (`/query`)
  - `DataBrowserPage` (`/data-browser`)
  - `StructurePage` (`/structure`)
  - `UsersPage` (`/users`)
  - `ImportExportPage` (`/import-export`)
  - `BackupPage` (`/backup`)
  - `MonitoringPage` (`/monitoring`)
  - `PluginsPage` (`/plugins`)
  - `SettingsPage` (`/settings`)
  - `AboutPage` (`/about`)
- Registered all 14 routes in TanStack Router (`apps/web/src/router/index.tsx` & `routes.ts`).

### Changed
- Wired every item in `FeatureSidebar` to real TanStack Router `<Link>` routes with pathname-based active state highlighting (`useRouterState`).
- Updated `DashboardPage` Quick Actions to navigate to `/connections`, `/query`, and `/login`.
- Updated `docs/architecture/ROUTING.md` and `README.md` for `v0.3.0`.

## [0.2.0] - 2026-12-04

### Added
- Installed `motion` (`motion/react`) for smooth spring-based sidebar and accordion animations.
- Dual-sidebar navigation shell (`AppShell`, `useSidebarStore`, `useIsDesktop`):
  - **Left Sidebar (`DatabaseSidebar`)**: phpMyAdmin-style collapsible database explorer tree with dummy connections, databases, tables, views, icons, and search filter.
  - **Right Sidebar (`FeatureSidebar`)**: Feature/page picker aligned with PRD Section 6, theme switcher, and user profile/logout.
- `TopHeader` with directional arrow toggle (`ArrowRight` to open / `ArrowLeft` to close Left Sidebar) beside the page title and Hamburger (`Menu` / `X`) button on the right to toggle the Right Sidebar.
- VS Code-style push/resize layout on desktop (`>= 1024px`) and non-intrusive slide-over drawers on mobile (`< 1024px`).
- Added navigation architecture documentation (`docs/architecture/NAVIGATION.md`).

### Removed
- Removed notification bell icon from `TopHeader`.

## [0.1.0] - 2026-12-04

### Added
- Compressed official DataPro brand assets into lossless-grade WebP files (`datapro-logo-dark.webp`, `datapro-logo-light.webp`, `datapro-logo-horizontal-light.webp`, and `datapro-icon.webp`).
- Device-aware theme system (`useThemeStore` + `useDeviceTheme`) following `prefers-color-scheme` by default with live OS theme change listener and Tailwind v4 `.dark` variant.
- Login page (`/login`) featuring the theme-adaptive DataPro logo above a `username` & `password` form with Zod v4 validation and password visibility toggle.
- Simple monochrome Dashboard (`/`) with responsive sidebar/drawer, KPI summary cards, P0 connection overview, quick actions, and recent query activity table powered by TanStack Query, TanStack Table v9, Zustand, and Lucide icons.

### Removed
- Removed remaining Vite starter assets (`hero.png`, `react.svg`, `vite.svg`, `favicon.svg`, `icons.svg`), `ViteSetupPage.tsx`, and `App.css`.

### Changed
- Updated root route `/` from the Vite setup page to `DashboardPage` and added `/login` to the TanStack Router route tree.
- Updated `apps/web/index.html` favicon to `/images/datapro-icon.webp`.

## [0.0.1] - 2026-12-04

### Changed
- Removed all 155 temporary `ex.js` placeholder files across the repository.
- Configured npm Workspaces (`apps/*`, `packages/*`, `packages/adapters/*`) with dedicated `package.json` manifests.
- Moved root Vite template files (`src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.app.json`, `tsconfig.node.json`) into `apps/web/` and removed root `src/` and `public/`.
- Replaced root `README.md` with DataPro Admin Panel workspace documentation.

### Added
- Structured TanStack Router setup in `apps/web/src/router/` (`routes.ts`, `root.tsx`, `index.tsx`) with `/` rendering the initial Vite setup view and a 404 fallback route.
- `QueryClientProvider` and router integration in `apps/web/src/app/App.tsx`.
- Minimal Fastify 5 bootstrap in `apps/server/src/` with `/api/v1/system/health`.
- Shared configuration baselines in `configs/typescript/base.json`, `configs/eslint/base.config.mjs`, and `configs/vitest/base.config.ts`.
- Documentation for versioning policy (`docs/development/VERSIONING.md`), workspace structure (`docs/development/WORKSPACE_STRUCTURE.md`), and frontend routing (`docs/architecture/ROUTING.md`).

### Security
- Updated `.gitignore` to exclude runtime files under `storage/*/*` (while preserving folder structure via `.gitkeep`).
