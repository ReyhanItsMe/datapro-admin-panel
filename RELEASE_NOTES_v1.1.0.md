# Catatan Rilis — DataPro Admin Panel v1.1.0

Tanggal: 4 Desember 2026
Tag: `v1.1.0` · Perubahan dari `v1.0.2`

---

## Kenapa rilis ini ada

Screenshot terminal dari Termux menunjukkan aplikasi berjalan normal, tapi log-nya
menumpahkan JSON pino mentah — satu objek panjang per kejadian, **dua baris per request**
(`incoming request` + `request completed`), termasuk untuk setiap `.js`, `.css`, dan `.woff2`
yang dimuat browser. Server yang sehat pun terlihat seperti sedang error.

v1.1.0 mengganti seluruh presentasi log, tanpa mengubah API atau konfigurasi yang ada.

## Yang berubah

### Sebelum

```json
{"level":30,"time":179654055806,"pid":24246,"hostname":"localhost","reqId":"req-1","req":{"method":"GET","url":"/","host":"127.0.0.1:8080","remoteAddress":"127.0.0.1","remotePort":34506},"msg":"incoming request"}
{"level":30,"time":179654055806,"pid":24246,"hostname":"localhost","reqId":"req-1","res":{"statusCode":200},"responseTime":31.3,"msg":"request completed"}
{"level":30,"time":179654055804,"pid":24246,"hostname":"localhost","reqId":"req-2","req":{"method":"GET","url":"/fonts/inter-latin.woff2", …},"msg":"incoming request"}
```

### Sesudah

```text
  ▌ DataPro Admin Panel v1.1.0
  ────────────────────────────────────────────────────────────
  URL       http://127.0.0.1:8080
  Login     root (tanpa password)
  Data      /data/data/com.termux/files/home/project/app/datapro-admin-panel/storage
  UI        …/apps/web/dist
  Log       pretty · LOG_LEVEL=info

15:07:01  HTTP   GET   /                                200    7ms
15:07:01  HTTP   GET   /api/v1/auth/me                  200    3ms
15:07:01  HTTP   GET   /favicon.ico                     304    1ms   ← hanya dengan LOG_LEVEL=debug
15:07:04  WARN   Hasil build web belum ada — server berjalan sebagai API saja.
15:07:09  ERROR  Gagal memuat koneksi "mysql-prod"      code=DB_UNREACHABLE
                    at Connection.load (connectionService.ts:88:11)
```

| Perilaku | Detail |
| --- | --- |
| Satu baris per request | Pasangan `incoming request` / `request completed` dihapus, diganti satu baris akses |
| Aset statis senyap | `/assets/*`, `/images/*`, font, `favicon.ico` turun ke level `debug`; error tetap selalu tampil |
| Warna per kelas status | hijau `2xx`, sian `3xx`, kuning `4xx`, merah `5xx` |
| Kolom sejajar | jam, level, method, path (dipotong dari kiri), status, durasi |
| Stack trace terbaca | diindentasi, header `Error: …` yang menduplikasi pesan dibuang |
| Banner startup | versi, URL, cara login, folder data, folder UI, mode log — satu tempat |

### Kontrol dari lingkungan

```bash
LOG_LEVEL=debug npm start     # sertakan aset statis & langkah lifecycle
LOG_FORMAT=json  npm start    # JSON satu baris untuk Docker/systemd/log collector
NO_COLOR=1       npm start    # tanpa warna ANSI
npm start | tee log.txt       # otomatis JSON: stdout bukan terminal
```

Mode dipilih otomatis (terminal → `pretty`, pipe/container → `json`), jadi tidak ada
perubahan yang perlu dilakukan pengguna lama. Image Docker kini menyetel `LOG_FORMAT=json`.

### Kesalahan startup tidak lagi berupa stack trace

```text
✗ Konfigurasi remote access tidak aman:
  - Remote access tidak boleh aktif tanpa autentikasi. …

  Periksa datapro.config.json, atau jalankan: npm run setup -- --force
```

```text
✗ Port sudah dipakai proses lain. Ubah `server.port` lalu restart.

  Port 8080 sudah dipakai. Coba: npm start -- --port 8081
```

## Keamanan

- **Query string tidak pernah dicatat.** `GET /api/v1/connections?token=…` tampil sebagai
  `/api/v1/connections`. URL diambil tanpa query/fragmen sebelum masuk log.
- **Celah redaksi ditutup.** `createLoggerRedactOptions()` hanya mendaftar pola `*.password`,
  `*.token`, dan sejenisnya — pola itu **tidak** menangkap field di akar objek, sehingga
  `log.info({ password: '…' })` tercetak apa adanya. Path top-level (`password`, `secret`,
  `token`, `blowfishSecret`, `authorization`, `cookie`, dst.) kini ikut disensor `[REDACTED]`.

## Perbaikan lain

- `disableRequestLogging` (deprecated di Fastify 5.12) diganti `LogController` khusus —
  tidak ada lagi peringatan deprecation saat server mulai.
- Satu sumber versi: `apps/server/src/version.ts` (`APP_VERSION`), dipakai banner dan
  `GET /api/v1/system/info`. Uji baru gagal bila nilainya menyimpang dari `package.json`.
- `scripts/start.mjs` tidak lagi mencetak URL-nya sendiri (dulu tetap menampilkan `8080`
  walau port diatur lewat `DATAPRO_PORT`); banner server yang menjadi satu-satunya sumber.
- Banner menampilkan alamat IP LAN saat server bind ke `0.0.0.0`, bukan `localhost`.

## Pengujian

- **50 uji baru** di `apps/server/src/logging/` (`logFormat`, `requestLog`, `logger`, `banner`)
  dan `version.test.ts`: format baris, pemotongan path, warna status, buffering JSON yang
  terpotong antar-chunk, mode json, redaksi kredensial, banner, serta `resolveDisplayUrl`.
- Gate repo: build ✓, lint ✓, typecheck ✓, **64 berkas uji / 430 uji lulus**.
- Diperiksa langsung di pseudo-TTY (`script -qec …`): banner, warna, dan baris request tampil
  sesuai contoh di atas; `LOG_LEVEL=debug` memunculkan aset statis; `LOG_FORMAT=json`
  mengembalikan JSON satu baris.

## Cara memperbarui

```bash
cd datapro-admin-panel
git pull
npm start
```

Tidak ada perubahan konfigurasi, skema, atau data. `datapro.config.json` dan `storage/`
tidak tersentuh.
