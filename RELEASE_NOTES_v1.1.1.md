# Catatan Rilis — DataPro Admin Panel v1.1.1

Tanggal: 4 Desember 2026
Tag: `v1.1.1` · Perubahan dari `v1.1.0`

---

## Kenapa rilis ini ada

Setelah v1.1.0, terminal masih menampilkan log JSON lama, **padahal** perintah yang dijalankan adalah:

```text
> datapro-admin-panel@1.0.0 start:prod
> node apps/server/dist/index.js
```

Dua hal terbaca dari situ:

1. **Versinya masih `1.0.0`** — berkas v1.1.0 belum benar-benar terpasang di repo itu.
2. **`start:prod` melewati build** — `dist/` berisi JavaScript hasil kompilasi lama, jadi perubahan
   di `src/` (modul logging baru) tidak pernah masuk ke kode yang dijalankan.

Salah desain di pihak saya: perintah "jalankan build" tidak memeriksa apakah build-nya memang dari
sumber yang sekarang. v1.1.1 menutup celah itu.

## Perubahan

### `npm run start:prod` tidak lagi menyajikan build usang

| Perintah | Perilaku |
| --- | --- |
| `npm run start:prod` | Menjalankan build produksi; **membangun ulang dulu bila build usang** |
| `node apps/server/dist/index.js` | Tanpa pemeriksaan sama sekali (untuk container immutable) |
| `npm start` | Alur lengkap: install → wizard → build → serve |

### Build kini punya identitas

Setiap `npm run build` menulis `apps/server/dist/build-info.json`:

```json
{ "name": "@datapro/server", "version": "1.1.1", "builtAt": "2026-12-06T08:43:24.562Z", "node": "v20.20.2" }
```

`scripts/start.mjs` dan `npm run doctor` membandingkan versi itu dengan `package.json`:

```text
  ! hasil build          hasil build dari v1.0.0, sumber sekarang v1.1.1 → npm run build
```

Pemeriksaan versi berjalan **sebelum** perbandingan mtime, karena `dist` lama bisa saja punya mtime
lebih baru daripada sumbernya (persis terjadi bila zip rilis diekstrak di atas folder lama).

### Server memperingatkan dirinya sendiri

Bila `dist` yang berjalan memang lebih tua dari sumber, server mencetak satu baris peringatan saat
mulai — berlaku juga bila dijalankan lewat `node apps/server/dist/index.js`:

```text
08:45:39  WARN   Kode server yang berjalan masih v1.1.1, sedangkan sumber sudah v1.1.2. Jalankan: npm run build
```

## Pengujian

- **19 uji** untuk berkas `start.mjs` + `version.ts`, termasuk empat skenario baru: penanda build
  berbeda versi, penanda hilang (dist sebelum v1.1.1), build yang sudah mutakhir (tidak boleh build
  ulang), dan laporan `--doctor`.
- Diuji langsung: penanda dipalsukan ke `v1.0.0` → `npm run start:prod` mendeteksi lalu membangun
  ulang sendiri; `npm run doctor` keluar dengan kode `1` dan menyebut versinya.
- Gate repo: build ✓, lint ✓, typecheck ✓, **64 berkas uji / 437 uji lulus**.

## Cara memperbarui (penting)

Karena repo masih `1.0.0`, lakukan sekali dari awal:

```bash
cd ~/project/app/datapro-admin-panel

# 1. pastikan berkas v1.1.1 benar-benar ada
node -p "require('./package.json').version"     # harus 1.1.1
ls apps/server/src/logging                      # harus ada banner.ts, logFormat.ts, dll.

# 2. buang build lama, lalu bangun ulang
rm -rf apps/server/dist apps/web/dist packages/*/dist
npm run build

# 3. jalankan
npm start          # atau: npm run start:prod
```

Untuk memastikan yang berjalan sudah benar, cek banner startup: harus ada baris
`▌ DataPro Admin Panel v1.1.1`, dan baris log berupa `HTTP  GET  /  200  7ms` — bukan JSON.
