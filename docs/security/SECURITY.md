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
