# Catatan Rilis — DataPro Admin Panel v1.0.2

Tanggal: 4 Desember 2026
Tag: `v1.0.2` · Perubahan dari `v1.0.0` / `v1.0.1`

---

## Kenapa rilis ini ada

Setelah v1.0.0 di-push, `git clone` di Termux berhenti dengan:

```
npm error 404 Not Found - GET https://registry.npmjs.org/@datapro%2fcontracts - Not found
```

Penyebabnya: `packages/plugin-sdk/package.json` masih mematok `"@datapro/contracts": "0.30.0"`.
Karena versi itu tidak ada di workspace, npm menganggapnya paket publik dan mencarinya ke
npmjs.com — yang tentu saja tidak punya paket `@datapro/*` milik repo ini.

v1.0.1 memperbaiki pin tersebut. **v1.0.2 membuat masalah ini tidak bisa lagi menggagalkan
install**, siapa pun yang meng-clone dan apa pun isi lockfile yang ter-commit.

## Yang baru

### `npm start` kini memperbaiki dirinya sendiri

Sebelum menyentuh jaringan, `scripts/start.mjs` mengaudit `package-lock.json`:

| Kondisi lockfile | Tindakan otomatis |
| --- | --- |
| Entri `node_modules/@datapro/*` tanpa `"link": true` | dipindahkan ke `package-lock.json.bak-<waktu>`, `node_modules` sisa install lama dibuang, install ulang |
| File tidak bisa di-parse (JSON rusak) | idem |
| Konsisten | dibiarkan apa adanya |

Jika `npm install` tetap gagal, pemulihan berjalan berlapis:

1. `npm install` biasa
2. lockfile dikarantina → install ulang dari manifest
3. `--legacy-peer-deps` → untuk galat arborist npm 10
   `Cannot read properties of null (reading 'edgesOut')` (bug peer-set, terpicu `vitest`)
4. `--max-old-space-size=2048` → untuk Termux / VPS kecil yang kena kode `137`
   (digabung dengan `NODE_OPTIONS` yang sudah ada, tidak menimpanya)

Setiap langkah dicetak apa adanya, jadi kalau ada yang aneh, terminal menunjukkan langkah mana
yang dipakai.

### `npm run doctor`

Laporan satu layar untuk menjawab "kenapa `npm start` begini?":

```
  ✓ Node.js              20.20.2 (butuh ≥ 20.19.0)
  ✓ npm                  10.8.2
  ✓ package-lock.json    konsisten
  ✓ node_modules         ada
  ✓ tautan workspace     /home/…/datapro-admin-panel/packages/core
  ✓ datapro.config.json  ada (admin: root, tanpa password)
  ✓ hasil build          mutakhir
```

Kode keluar `1` bila ada yang perlu diperhatikan — berguna juga di skrip CI.

### `npm run start:prod` + README "Run the build without dev mode"

Sebelumnya README hanya menjelaskan `npm start` (yang selalu install → wizard → build → serve) dan
`npm run dev` (Vite + HMR). Tidak ada petunjuk menjalankan **hasil build** secara langsung.

Sekarang ada `npm run start:prod` = `node apps/server/dist/index.js`, beserta satu bagian README berisi:

- urutan produksi lengkap: `npm install` → `npm run setup -- --yes` → `npm run build` → `npm run start:prod`;
- perintah pembaruan: `git pull && npm install && npm run build && npm run start:prod`;
- tabel variabel lingkungan: `DATAPRO_PORT`, `DATAPRO_HOST`, `DATAPRO_CONFIG_PATH`,
  `DATAPRO_STORAGE_DIR`, `NODE_ENV`;
- contoh unit **systemd** dan **pm2**.

Terverifikasi: `DATAPRO_PORT=8125 npm run start:prod` → `Server listening`, `GET /` = `200`,
`GET /login` = `200` — tanpa Vite, tanpa wizard, tanpa install ulang.

### `npm start -- --dry-run`

Menjalankan seluruh alur (audit → install → setup → build) tanpa menyalakan server. Dipakai
untuk menguji perubahan konfigurasi tanpa memblokir port.

## Bukti pengujian

- **Clone tiruan dengan lockfile rusak** (entri `@datapro/contracts` menunjuk registry),
  tanpa `node_modules`, tanpa hasil build — dijalankan `npm start` dengan npm asli:
  lockfile dikarantina → `npm install` gagal `edgesOut` → `--legacy-peer-deps` berhasil →
  build → `Server listening`, `GET /` = `200`, `/health` = `200`.
  Lockfile hasil pemulihan: **0 entri `@datapro/*` non-link**, `contracts` 1.0.2.
- **9 uji otomatis baru** (`tests/start/self-heal.test.ts`) memakai `npm` palsu di `PATH`,
  jadi tiap cabang pemulihan (lockfile basi, lockfile rusak, gagal 404, OOM 137,
  `edgesOut`, tidak perlu install) teruji deterministik tanpa jaringan.
- Gate repo: build ✓, lint ✓, typecheck ✓, **60 berkas uji / 377 uji lulus**.

## Cara memperbarui

```bash
cd datapro-admin-panel
git pull
rm -rf node_modules package-lock.json   # sekali saja, membuang sisa v1.0.0 yang rusak
npm start
```

Sesudah v1.0.2 terpasang, langkah `rm -rf` tidak diperlukan lagi untuk pembaruan berikutnya.
