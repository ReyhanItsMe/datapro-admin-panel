# DataPro Admin Panel v1.0.0

**Release pertama yang siap dipakai orang lain.** Clone, jalankan satu perintah, langsung pakai.

```bash
git clone https://github.com/reyhanitsme/datapro-admin-panel.git
cd datapro-admin-panel
npm start
```

`npm start` mengurus semuanya sendiri: cek versi Node → `npm install` bila perlu → wizard penyiapan (bila
`datapro.config.json` belum ada) → `npm run build` bila hasil build belum ada → menjalankan server. UI dan API
dilayani satu proses di **<http://127.0.0.1:8080>**.

---

## ✨ Sorotan

### Satu perintah, nol langkah manual
Tidak ada lagi urutan `npm install && npm run generate:secret && cp config.example && npm run build && …`.
Lima langkah dijalankan otomatis dan dilewati bila sudah beres, jadi `npm start` kedua selesai dalam hitungan detik.

### Wizard penyiapan di terminal
Seperti `laravel new` — akses LAN (y/N), port, username admin, aktifkan password (input tersembunyi +
konfirmasi), folder penyimpanan. Wizard menulis `datapro.config.json` dengan mode `600`, membuat secret 64-hex,
dan menyiapkan `storage/`.

```text
1/4  Server
? Bisa diakses dari perangkat lain di jaringan ini? (y/N) n
? Port server [8080]
2/4  Akun admin
? Username admin [root]
? Pakai password untuk login? (y/N) y
? Password admin (min. 8 karakter): ********
3/4  Penyimpanan
? Folder penyimpanan [./storage]
4/4  Selesai   ✓ Konfigurasi ditulis · ✓ Secret 64-hex · ✓ Admin: root (dengan password)
```

Non-interaktif untuk CI/Docker:
`npm start -- --yes --port 9090 --username admin --password 'rahasia123'`
(atau env `DATAPRO_HOST`, `DATAPRO_PORT`, `DATAPRO_ADMIN_USERNAME`, `DATAPRO_ADMIN_PASSWORD`).

### UI + API dalam satu port
Server kini menyajikan hasil build web (`apps/web/dist`) dengan SPA fallback, cache `immutable` untuk aset ber-hash,
`no-cache` untuk `index.html`, dan proteksi path traversal. Sebelumnya hasil `npm run build` tidak pernah tersaji
sehingga UI hanya bisa dibuka lewat Vite dev server.

### Enam engine, satu antarmuka
MySQL · MariaDB · PostgreSQL · MongoDB · Redis · SQLite — dengan matriks kemampuan (`supports()` di
`@datapro/core`) sehingga UI tidak pernah menawarkan aksi yang tidak didukung engine.

---

## 🔒 Perbaikan keamanan

| Masalah | Perbaikan |
| --- | --- |
| Login dengan password kosong tetap diterima saat password sudah diatur (`allowNoPassword: true`) | Mode tanpa password hanya berlaku bila password memang kosong |
| `datapro.config.json` (berisi `blowfishSecret`) ikut dalam artefak rilis | Dikecualikan dari paket rilis & tetap di `.gitignore` |
| Rate limiter menghitung permintaan aset statis | Hanya `/api` dan `/ws` yang dihitung |

Praktik keamanan bawaan: bind `127.0.0.1` kecuali dibuka sendiri, CSRF pada semua request yang mengubah data,
rate limit login & API, security header, password koneksi terenkripsi dengan secret lokal, plugin berjalan di host
iframe terpisah dengan izin enum tertutup. Tanpa telemetri, tanpa panggilan ke layanan pihak ketiga.

---

## 🐛 Perbaikan lain

- **Batas waktu kueri kini dihormati juga di SQLite.** Adapter memakai `sql.js` (WASM) yang sinkron sehingga timer
  tidak sempat berjalan; `QueryEngine` menambahkan lapis `enforceDeadline` — hasil yang melewati tenggat dibuang
  (`QUERY_ERROR`), bukan dikembalikan sebagai sukses.
- **Shutdown bersih.** `SIGINT`/`SIGTERM` menjalankan urutan LIFO: batalkan kueri aktif → putuskan koneksi DB →
  tutup tunnel SSH → hentikan scheduler backup.
- Docker: `npm ci` sebelumnya hanya menyalin sebagian `package.json` (berisiko gagal); compose me-mount berkas
  config yang keliru.

---

## 📦 Isi rilis

- Kode sumber lengkap monorepo (apps + packages + plugins + docs + scripts)
- `LICENSE` — MIT © 2026 PrixmaStudio
- CI: `.github/workflows/ci.yml` (Node 20 & 22: build, typecheck, lint, test; plus build image Docker)
- Dokumentasi: `docs/` — arsitektur, API, adapter, plugin SDK, keamanan, roadmap

**Syarat:** Node.js ≥ 20.19 (disarankan 22 LTS). Opsional: `mysqldump`/`pg_dump`/`mongodump` untuk mode backup native.

**Uji mutu:** build 0 error · typecheck 0 error · lint 0 error/0 warning · **368 test di 59 berkas** ·
`typecheck:plugins` bersih · uji clone-baru end-to-end (wizard → build → login → Ctrl+C bersih).

---

## 🚀 Setelah terpasang

1. Buka <http://127.0.0.1:8080>, login (`root`, dengan/tanpa password sesuai wizard).
2. **Connections → New connection**, pilih engine, isi host/port/user/password, **Test**, lalu **Connect**.
3. Jelajahi tabel di **Explorer**, jalankan kueri di **Query**, ambil backup di **Backup**.

Akses dari HP/tablet: jawab **y** pada akses LAN (atau set `server.host` = `0.0.0.0`), aktifkan password, lalu buka
`http://<ip-komputer>:8080`.

---

## Catatan kompatibilitas

Rilis pertama — belum ada jalur upgrade dari versi sebelumnya. Data pengguna ada di `storage/` dan
`datapro.config.json` (keduanya tidak tersentuh oleh `git pull && npm start`).

Dokumentasi lengkap: [`README.md`](README.md) · [QUICKSTART](docs/development/QUICKSTART.md) ·
[CHANGELOG](CHANGELOG.md) · [Arsitektur](docs/architecture/)

Dibuat & dipelihara oleh **PrixmaStudio** — <https://github.com/reyhanitsme>.
