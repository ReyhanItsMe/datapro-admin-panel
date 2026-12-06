# Catatan Rilis — DataPro Admin Panel v1.2.1

Tanggal: 4 Desember 2026
Tag: `v1.2.1` · Perubahan dari `v1.2.0`

---

> **Status 4 Desember 2026 — sudah beres.** Rilis `1.2.0` **disetujui dan terbit**. Registry kini
> memuat `["0.0.0-stage", "1.2.0"]` dengan dist-tag `latest → 1.2.0`, dan `npx create-datapro`
> berhasil memasang 397 berkas dari npm. Placeholder `0.0.0-stage` tinggal sebagai versi mati yang
> tidak pernah terpilih lagi — boleh didiamkan, atau ditandai dengan `npm deprecate`.

## Yang sebenarnya terjadi di npm

Paket `datapro-admin-panel` tampil sebagai `0.0.0-stage` dengan judul
*"Temporary Holding Version"*. Itu **bukan** rilis kamu yang rusak, dan **bukan** juga metadata
paketmu:

| Yang terlihat di halaman npm | Kenyataan |
| --- | --- |
| Versi `0.0.0-stage` | Placeholder npm untuk *staged publishing* |
| `License: none`, `Keywords: none` | Placeholder tidak membawa metadata paketmu |
| `0 Dependencies` | idem |
| "awaiting a staged release" | Rilis 1.2.0 sudah **di-stage**, menunggu persetujuan dengan 2FA |

Registry hanya punya satu versi:

```bash
$ npm view datapro-admin-panel versions --json
["0.0.0-stage"]
```

Tarball placeholder itu **367 byte**:

```bash
$ tar -tzf datapro-admin-panel-0.0.0-stage.tgz
package/package.json
package/README.md
$ tar -xzOf … package/package.json
{"name":"datapro-admin-panel","version":"0.0.0-stage","stub":true,
 "description":"Temporary package placeholder for staged publishing"}
```

## Melepasnya

```bash
npm stage list datapro-admin-panel     # catat stage-id
npm stage view <stage-id>              # periksa isinya
npm stage approve <stage-id>           # 2FA → langsung terbit
```

Atau batalkan dengan `npm stage reject <stage-id>`. **Jangan `npm publish` ulang versi 1.2.0** —
indeks versi dipakai bersama versi staged, jadi akan bentrok.

Bila tidak ada versi lain yang terbit dalam **30 hari**, placeholder *dan* rilis staged dihapus npm.

## Perbaikan di rilis ini

`create-datapro` versi pertama akan mengekstrak placeholder 367 byte itu dan menyatakan pemasangan
berhasil — folder "aplikasi" tanpa kode. Sekarang isi arsip diperiksa:

- `stub: true` → ditolak
- versi placeholder (`0.0.0-stage`) → ditolak
- nama paket lain, versi tidak cocok dengan permintaan, data bukan `.tar.gz` → ditolak
- struktur wajib (`apps/server/package.json`, `apps/web/package.json`, `scripts/start.mjs`) tidak
  lengkap → ditolak

Penolakan tidak berhenti di situ: scaffolder otomatis mencoba sumber berikutnya (tarball tag
GitHub). Bila `latest` di registry menunjuk placeholder, ia menyebut langkah perbaikannya alih-alih
mengunduh.

Tambahan: opsi `--source npm|github|auto`, dan bagian baru di `docs/development/PUBLISHING.md`.

## Verifikasi

- **36 uji** di `tests/create-datapro/`, termasuk fixture placeholder asli (2 berkas, `stub: true`),
  urutan npm → GitHub, `--source npm` yang tidak menyentuh GitHub, dan `main()` yang berhenti dengan
  pesan staged publishing.
- Diuji **terhadap registry npm sungguhan** (kondisi saat ini, hanya `0.0.0-stage`): scaffolder
  menolak, tidak meninggalkan folder sampah, dan menyebut `npm stage approve`.
- Diuji **terhadap repo GitHub sungguhan**: `--version 1.2.0` berhasil memasang 399 berkas dari tag
  `v1.2.0`, lengkap dengan `package-lock.json` dari tag tersebut.
- Gate repo: build ✓, lint ✓, typecheck ✓, **65 berkas uji / 473 uji lulus**.

## Urutan yang disarankan

Langkah 1 sudah selesai (rilis 1.2.0 terbit). Sisanya:

```bash
# 1. ✅ selesai — 1.2.0 sudah terbit lewat npm stage approve
npm view datapro-admin-panel version        # → 1.2.0

# 2. tag untuk rilis ini + publikasi scaffolder yang sudah diperkuat
git tag v1.2.1 && git push origin main --tags
cd packages/create-datapro && npm publish   # create-datapro 1.0.1

# 3. (opsional) rilis aplikasi 1.2.1
cd ../.. && npm publish

# 4. (opsional) rapikan placeholder supaya tidak ada yang memasangnya
npm deprecate datapro-admin-panel@0.0.0-stage "Placeholder staged publishing — gunakan versi terbaru"
```

Selama `create-datapro` belum terbit, pengguna bisa memasangnya manual:

```bash
npm i -g ~/create-datapro-1.0.1.tgz     # tarball yang disertakan di workspace
create-datapro panel-saya --version 1.2.0
```
