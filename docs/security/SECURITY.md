# Security Architecture

DataPro Admin Panel dirancang dengan prinsip **local-first** dan perlindungan berlapis:

1. **Session & Password Verification (`@datapro/security`)**:
   - Password hash disimpan memakai `scrypt` dengan salt acak dan diverifikasi menggunakan `crypto.timingSafeEqual`.
   - Login rate-limiter membatasi percobaan gagal berturut-turut per IP.
   - Mode lokal tanpa password hanya aktif apabila `auth.allowNoPassword: true` di `config.json`.
2. **Blowfish-Style Credential Vault**:
   - Seluruh password database, password SSH, SSH Private Key PEM, dan SSL Client Private Key dienkripsi *at rest* memakai `auth.blowfishSecret` (minimal 64 karakter).
   - Endpoint API publik (`GET /connections`) **tidak pernah** mengembalikan secret mentah, melainkan hanya flag boolean seperti `hasPassword`, `hasSshSecret`, dan `hasCustomSsl`.
3. **CSRF & Cookie Protection**:
   - Session cookie bersifat `HttpOnly` + `SameSite=Lax`.
   - Seluruh endpoint mutasi (`POST`, `PUT`, `PATCH`, `DELETE`) dan WebSocket memeriksa autentikasi serta kecocokan header `X-CSRF-Token`.
4. **Query & Filesystem Guardrails**:
   - Identifier SQL di-quote sesuai dialek engine (`backtick` vs `double-quote`).
   - Penghapusan database sistem (`mysql`, `information_schema`, `postgres`, `template0`, `template1`, dll.) diblokir di server.
   - Browser file SQLite dibatasi di dalam direktori workspace/home/temp yang sah.
5. **Plugin Security Sandbox (`pluginSecurityScanner.ts`, `pluginLoaderService.ts`, `SandboxedPluginHost.tsx`)**:
   - Static scanner menolak modul Node berbahaya (`child_process`, `fs`, `net`, `process.env`, `eval`, `new Function`, `fetch`/`document.cookie` di client).
   - Verifikasi `trustedHash` SHA-256 + persetujuan manual **Audit & Trust** mencegah kode komunitas berjalan diam-diam atau dimodifikasi tanpa otorisasi.
   - Backend plugin berjalan di `Worker` + `node:vm` (`codeGeneration: { strings: false, wasm: false }`) berbatas waktu 2 detik, dan UI plugin berjalan di `<iframe sandbox="allow-scripts">` tanpa `allow-same-origin`.

6. **Header Keamanan, Rate Limit & Redaksi Log (`apps/server/src/middleware/`, `apps/server/src/utils/secretRedactor.ts`)**:
   - Seluruh respons API memuat `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-DNS-Prefetch-Control: off`, `X-Permitted-Cross-Domain-Policies: none`, dan `Permissions-Policy` yang menutup kamera/mikrofon/geolokasi/USB.
   - Respons `/api/v1/*` memakai `Cache-Control: no-store` agar data database tidak tersimpan di cache browser/proxy.
   - `SlidingWindowLimiter` membatasi permintaan per IP pada dua bucket: `default` 600/menit dan `heavy` 120/menit (eksekusi query, baca tabel, backup/restore, export/import, browse filesystem, runtime plugin). Pelanggaran menghasilkan `429 RATE_LIMITED` dengan header `Retry-After` dan `X-RateLimit-*`.
   - `redactSecrets()` + `redactObject()` membersihkan password, token, API key, kredensial URI, header `Authorization`/`Cookie`, dan private key PEM dari pesan error maupun log; logger Pino juga dikonfigurasi dengan `redact` untuk header auth/cookie.

7. **Kebijakan Remote Access (`apps/server/src/middleware/remoteAccessGuard.ts`)**:
   - Binding default hanya ke `127.0.0.1`/`::1`. Apabila `server.host` diubah ke alamat non-loopback, server **menolak start** selama `auth.allowNoPassword: true` atau password kosong; override hanya lewat `DATAPRO_ALLOW_INSECURE_REMOTE=true`.
   - Remote access tanpa TLS dan password admin plaintext dilaporkan sebagai peringatan saat startup (gunakan reverse proxy HTTPS + `npm run generate:password`).

8. **Kontrak Error Seragam (`apps/server/src/errors/`)**:
   - Semua kegagalan mengembalikan `{ success: false, code, message, details?, requestId }` dengan `code` mesin yang stabil, sehingga frontend tidak perlu mencocokkan teks pesan.
   - Kode driver database (MySQL/MariaDB, PostgreSQL, SQLite, MongoDB) dan errno Node dinormalisasi menjadi HTTP 400/403/404/409/502/503/504 yang tepat; stack trace tidak pernah dikirim ke klien.

9. **Sesi Tunggal per Request (`apps/server/src/decorators/requestAuthDecorator.ts`)**:
   - Verifikasi cookie sesi + derivasi token CSRF dijalankan sekali per request oleh hook `onRequest` dan disimpan di `request.authContext`; preHandler otorisasi tetap memeriksa CSRF untuk setiap mutasi sehingga tidak ada jalur bypass.

## Melaporkan kerentanan

Jangan buka issue publik untuk masalah keamanan. Gunakan **GitHub Security Advisory**:

<https://github.com/reyhanitsme/datapro-admin-panel/security/advisories/new>

Sertakan: versi DataPro, langkah reproduksi, dan dampak yang kamu lihat. Kami berusaha menjawab dalam 7 hari.
Bila kamu menemukan kebocoran secret (`datapro.config.json`, kredensial koneksi, isi `storage/`), **jangan**
lampirkan nilainya — cukup jelaskan lokasi dan jenisnya.

## Cakupan

| Termasuk | Di luar cakupan |
| --- | --- |
| Server API (`apps/server`) | Konfigurasi jaringan/firewall pengguna |
| Paket `@datapro/security` (auth, CSRF, enkripsi) | Kerentanan pada engine database itu sendiri |
| Pemuatan & sandbox plugin | Plugin pihak ketiga yang tidak ada di repo ini |
| Penyajian UI hasil build (`staticWeb`) | Reverse proxy / TLS milik pengguna |
