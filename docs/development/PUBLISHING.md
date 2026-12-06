# Menerbitkan DataPro ke npm

Panduan untuk **maintainer**. Pengguna tidak perlu membaca ini — cukup `npx create-datapro`.

---

## Dua paket, dua peran

| Paket | Isi | Dipakai dengan |
| --- | --- | --- |
| `datapro-admin-panel` | Seluruh kode aplikasi (monorepo apa adanya) | **Tidak** untuk `npm install` biasa — diunduh sebagai arsip oleh `create-datapro` |
| `create-datapro` | CLI kecil tanpa dependensi (~15 KB) | `npx create-datapro` |

> **Kenapa aplikasi tidak boleh dipasang langsung dengan `npm install`?**
> Repo ini monorepo: dependensi internal dideklarasikan `"@datapro/contracts": "*"` dan
> diselesaikan lewat `workspaces`. Di dalam repo itu benar; di registry npm, `npm install`
> akan mencari `@datapro/*` ke npmjs.com dan gagal dengan `404` — kejadian yang sama seperti
> rilis v1.0.0. Karena itu `create-datapro` **mengekstrak** arsip (struktur workspace utuh),
> bukan memasangnya sebagai dependensi.

---

## Checklist rilis

```bash
# 1. versi & changelog
#    naikkan versi di seluruh manifest + apps/server/src/version.ts
#    (uji apps/server/src/version.test.ts gagal bila keduanya menyimpang)
npm install --package-lock-only

# 2. gate
npm run build && npm run lint && npm run typecheck && npm test

# 3. commit & tag — tag wajib, dipakai untuk mengambil package-lock.json
git add -A
git commit -m "chore(release): v1.2.0"
git tag v1.2.0          # ← tanpa tag ini, create-datapro kehilangan lockfile
git push origin main --tags

# 4. terbitkan aplikasi (arsip yang diunduh create-datapro)
npm publish --dry-run            # periksa isi & ukuran dulu
npm publish                      # ~730 KB, ~390 berkas

# 5. terbitkan scaffolder (hanya bila berubah)
cd packages/create-datapro
npm publish
```

`npm publish` meminta autentikasi. Di Termux:

```bash
npm login          # ikuti tautan yang muncul, atau pakai token:
npm config set //registry.npmjs.org/:_authToken=<token>
```

Dua faktor (2FA) biasanya diwajibkan npm untuk paket publik; gunakan
`npm publish --otp=<kode>` bila diminta.

---

## Verifikasi setelah terbit

```bash
# 1. paketnya benar-benar ada dan versinya sesuai
npm view datapro-admin-panel version
npm view create-datapro version

# 2. uji pemasangan di folder bersih (jangan di dalam repo ini)
cd "$(mktemp -d)"
npx --yes create-datapro uji --version <versi>
ls uji/package.json uji/package-lock.json

# 3. jalankan
cd uji && npm start
```

Banner harus menampilkan versi yang sama dengan yang baru diterbitkan.

---

## Jebakan yang perlu diingat

| Hal | Kenyataan |
| --- | --- |
| `package-lock.json` tidak ikut ter-publish | npm **selalu** membuangnya dari tarball. `create-datapro` mengambilnya dari `raw.githubusercontent.com/.../v<versi>/package-lock.json`, jadi **tag wajib dibuat** |
| `dist/` tidak ikut ter-publish | Pengguna menjalankan `npm start` yang membangun sendiri (butuh devDependencies — wajar, mereka menginstal penuh) |
| Berkas sensitif | `datapro.config.json`, `storage/`, `*.zip`, `*.log` sudah dikecualikan lewat `.gitignore` + `files` default npm. Periksa dengan `npm publish --dry-run` |
| Nama paket | `datapro-admin-panel`, `create-datapro`, dan `datapro` masih bebas di npm per Desember 2026. Amankan dengan publish pertama |
| Versi terpisah | `create-datapro` punya siklus sendiri (mulai `1.0.0`); jangan disamakan dengan versi aplikasi |

---

## Bila perlu membatalkan rilis

```bash
npm unpublish datapro-admin-panel@1.2.0     # hanya 72 jam pertama
npm deprecate datapro-admin-panel@1.2.0 "Rilis bermasalah, pakai 1.2.1"
```

Setelah 72 jam, satu-satunya jalan adalah menerbitkan versi patch baru.
