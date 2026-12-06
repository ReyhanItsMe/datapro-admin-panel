# create-datapro

Pasang **DataPro Admin Panel** tanpa `git clone`:

```bash
npx create-datapro
# atau dengan nama folder sendiri
npx create-datapro panel-saya
```

Perintah itu mengunduh rilis DataPro terbaru dari npm, mengekstraknya ke folder tujuan,
menambahkan `package-lock.json` dari tag rilis (supaya versi dependensi persis sama dengan
yang diuji), lalu menjalankan `npm install`. Setelah selesai:

```bash
cd datapro-admin-panel
npm start
```

`npm start` menangani sisanya: wizard konfigurasi, build, dan server di
`http://127.0.0.1:8080`.

## Opsi

| Opsi | Arti |
| --- | --- |
| `--version <x>` | Pasang versi tertentu (bawaan: terbaru) |
| `--skip-install` | Jangan jalankan `npm install` (lakukan sendiri nanti) |
| `--force` | Timpa folder yang sudah berisi |
| `--yes`, `-y` | Non-interaktif |
| `--help`, `-h` | Bantuan |

Variabel lingkungan `DATAPRO_REGISTRY` bisa diarahkan ke registry lain (mis. Verdaccio):

```bash
DATAPRO_REGISTRY=http://localhost:4873 npx create-datapro
```

## Persyaratan

- Node.js **20.19.0+** (22 LTS disarankan)
- npm 9+
- Koneksi internet saat pemasangan

Bekerja di Linux, macOS, Windows (PowerShell), dan Termux. Ekstraksi arsip dilakukan di
JavaScript — tidak butuh `tar` atau `git` terpasang.

## Kalau gagal

| Gejala | Sebab & solusi |
| --- | --- |
| `Tidak bisa menentukan versi terbaru` | Registry tidak terjangkau, atau paket aplikasi belum di-publish. Pakai `--version x.y.z` |
| `Gagal mengunduh DataPro vX` | Baik registry maupun tarball GitHub gagal diakses — periksa jaringan/proxy |
| `folder sudah ada dan tidak kosong` | Pilih folder lain, atau tambahkan `--force` |
| `npm install` gagal | Tidak fatal: `npm start` mencoba lagi dan memperbaiki lockfile sendiri |

## Lisensi

MIT © PrixmaStudio
