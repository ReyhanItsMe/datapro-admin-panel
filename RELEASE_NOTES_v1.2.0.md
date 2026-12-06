# Catatan Rilis — DataPro Admin Panel v1.2.0

Tanggal: 4 Desember 2026
Tag: `v1.2.0` · Perubahan dari `v1.1.1`

---

## Yang baru: pasang lewat npm, tanpa `git clone`

```bash
npx create-datapro
cd datapro-admin-panel
npm start
```

Scaffolder mengunduh rilis dari registry npm, mengekstraknya, memulihkan **`package-lock.json`
dari tag rilis**, menjalankan `npm install`, lalu menyerahkan sisanya ke `npm start`
(wizard → build → server di `http://127.0.0.1:8080`).

```bash
npx create-datapro panel-saya                 # folder sendiri
npx create-datapro panel-saya --version 1.2.0  # versi tertentu
```

| Aspek | Detail |
| --- | --- |
| Ukuran paket aplikasi | 747 KB, 389 berkas |
| Ukuran scaffolder | **6,9 KB**, tanpa dependensi |
| Ekstraksi arsip | di JavaScript — tidak butuh `git` maupun `tar` |
| Platform | Linux, macOS, Windows (PowerShell), Termux, Docker |
| Sumber unduhan | registry npm → tarball tag GitHub (cadangan otomatis) |
| Registry lain | `DATAPRO_REGISTRY=http://localhost:4873 npx create-datapro` |

## Kenapa bukan `npm install datapro-admin-panel`

Repo ini monorepo: dependensi internal `"@datapro/contracts": "*"` hanya valid di dalam struktur
workspace. Dimasukkan sebagai dependensi npm, `npm install` akan mencarinya ke npmjs.com dan gagal
`404` — kejadian yang sama seperti rilis v1.0.0.

Karena itu `create-datapro` **mengekstrak arsip** (workspace tetap utuh), bukan memasangnya sebagai
dependensi. Paket `datapro-admin-panel` sengaja diterbitkan hanya sebagai bahan unduhan.

## Detail yang mudah terlewat

1. **npm selalu membuang `package-lock.json` dari tarball.** Tanpa penanganan, instalasi hasil
   scaffolder akan me-resolve ulang seluruh pohon dependensi — kondisi yang memicu bug arborist
   `edgesOut` (yang di v1.1.0 ditambal dengan `--legacy-peer-deps`). Scaffolder kini mengambil
   lockfile dari `raw.githubusercontent.com/…/v<versi>/package-lock.json`, jadi versi dependensi
   persis sama dengan yang diuji. Bila tag belum ada, instalasi tetap berjalan tanpa lockfile dan
   `npm start` memperbaiki sendiri.
2. **`npx` menjalankan CLI lewat symlink.** Versi pertama scaffolder keluar diam-diam dengan kode 0
   saat dipanggil lewat bin, karena perbandingan `argv[1]` tidak mengikuti symlink sehingga `main()`
   tidak pernah dipanggil. Ditemukan justru saat menguji lewat `npm i -g` + bin. Sekarang memakai
   `fs.realpathSync`, dengan uji regresi (`isEntryPoint`).
3. **`private: true` di root akan memblokir `npm publish`.** Kunci dibuka, ditambah `publishConfig`,
   deskripsi, dan kata kunci.

## Verifikasi

- **25 uji baru** (`tests/create-datapro/`): parsing argumen, versi Node, validasi folder tujuan,
  ekstraksi tar.gz sungguhan, penolakan path keluar folder (`../`, absolut, `C:\`), catatan pax,
  URL registry/GitHub, fallback npm → GitHub, validasi lockfile, `DATAPRO_REGISTRY`, pemanggilan
  lewat symlink, dan `main()` end-to-end tanpa jaringan.
- Diuji nyata: paket aplikasi dibuat dengan `npm pack` (747 KB, 389 berkas), disajikan dari registry
  HTTP lokal, lalu dipasang lewat **bin hasil `npm i -g`** → 389 berkas diekstrak, versi `1.2.0`,
  modul logging ada. Hasilnya di-`npm install --dry-run` → **604 paket, tanpa `edgesOut`**.
- Gate repo: build ✓, lint ✓, typecheck ✓, **65 berkas uji / 462 uji lulus**.

## Untuk maintainer: menerbitkan

Panduan lengkap ada di [`docs/development/PUBLISHING.md`](../docs/development/PUBLISHING.md).
Ringkasnya:

```bash
npm run build && npm run lint && npm run typecheck && npm test
git add -A && git commit -m "chore(release): v1.2.0"
git tag v1.2.0 && git push origin main --tags   # tag wajib (sumber lockfile)
npm publish                                      # paket aplikasi
cd packages/create-datapro && npm publish        # scaffolder (bila berubah)
```
