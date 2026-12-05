# Backend Local-First Authentication & Runtime Settings (`v0.11.0`)

Dokumen ini menjelaskan sistem autentikasi tunggal (*single-admin local auth*) bergaya phpMyAdmin (`datapro.config.json`) dan penyimpanan pengaturan runtime (`storage/settings.json`) pada DataPro Admin Panel.

Jalankan frontend dan backend sekaligus dengan `npm run dev` (atau terpisah dengan `npm run dev:web` dan `npm run dev:server`).

> **Catatan Update:** `datapro.config.json` tidak disertakan di dalam arsip rilis `.zip` (hanya `datapro.config.example.json`) agar konfigurasi secret/password lokal tidak tertimpa saat pembaruan. Jika `datapro.config.json` belum ada saat startup pertama, server akan membuatnya otomatis sekali dengan `blowfishSecret` 64 karakter acak.

## 1. File Konfigurasi (`datapro.config.json`)

Konfigurasi disimpan di root repository (`datapro.config.json`, dengan templat `datapro.config.example.json`):

```json
{
  "auth": {
    "blowfishSecret": "<64-karakter token acak>",
    "username": "root",
    "password": "",
    "encryptedPassword": false,
    "allowNoPassword": true,
    "sessionTtlSeconds": 43200
  },
  "server": {
    "host": "127.0.0.1",
    "port": 8080
  }
}
```

### Penjelasan Opsi `auth`
- **`blowfishSecret`** *(wajib, minimal 64 karakter)*: token penandatangan sesi (`HMAC-SHA256`) dan token CSRF, mirip `$cfg['blowfish_secret']` di phpMyAdmin. Server menolak berjalan jika panjangnya kurang dari 64 karakter.
- **`username`** *(default: `"root"`)*: nama admin lokal tunggal.
- **`allowNoPassword`** *(default: `true`)*:
  - `true`: mengizinkan masuk hanya dengan username (`root`) tanpa mengisi password (kolom password opsional).
  - `false`: kolom password **wajib** diisi dan diverifikasi.
- **`encryptedPassword`** *(default: `false`)*:
  - `true`: nilai `password` di `datapro.config.json` berupa hash `scrypt$<salt>$<hash>`; saat login, password yang diketik user di-hash ulang dengan salt tersebut dan dicocokkan secara *constant-time*.
  - `false`: nilai `password` di `datapro.config.json` dibandingkan langsung secara *constant-time* dengan input password.
- **`sessionTtlSeconds`** *(default: `43200` / 12 jam)*: masa berlaku cookie sesi `datapro_session`.

## 2. CLI Generator (`npm run generate:password` & `npm run generate:secret`)

- **`npm run generate:password`**: membuat hash `scrypt` dari password pilihan admin, lalu memperbarui `datapro.config.json` (`encryptedPassword: true`, `allowNoPassword: false`).
  - Mode non-interaktif: `npm run generate:password -- --password "rahasia-lab"`
  - Hanya mencetak hash tanpa menulis file: `npm run generate:password -- --password "rahasia-lab" --no-write`
  - Mode plain-text: `npm run generate:password -- --password "rahasia-lab" --plain`
- **`npm run generate:secret`**: menghasilkan `blowfishSecret` 64 karakter baru dan menyimpannya ke `datapro.config.json`.

## 3. Endpoint Auth API (`/api/v1/auth/*`)

- `GET /api/v1/auth/me`: mengembalikan status sesi aktif (`authenticated`, `username`, `csrfToken`) serta `authPolicy` publik (`allowNoPassword`, `defaultUsername`, `encryptedPassword`, `blowfishConfigured`) tanpa membocorkan password atau `blowfishSecret`.
- `POST /api/v1/auth/login`: memverifikasi username, kebijakan `allowNoPassword`, password (`scrypt` atau plain-text), menerapkan rate limit percobaan gagal (`LoginRateLimiter`), lalu menerbitkan cookie `datapro_session` (`HttpOnly`, `SameSite=Lax`) dan `datapro_csrf`.
- `POST /api/v1/auth/logout`: memvalidasi CSRF (jika sesi aktif) dan menghapus cookie sesi & CSRF.
- `GET /api/v1/system/health` *(publik)* & `GET /api/v1/system/info` *(dilindungi `createAuthPreHandler`)*.
