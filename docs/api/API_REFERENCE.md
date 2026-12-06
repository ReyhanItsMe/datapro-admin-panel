# DataPro Admin Panel — REST & WebSocket API Reference

Base URL: `http://127.0.0.1:8080/api/v1`  
Semua endpoint selain `/system/health` dan `/auth/login` mewajibkan session cookie (`datapro_session`) + header `X-CSRF-Token` untuk request mutasi (`POST`, `PUT`, `PATCH`, `DELETE`).

---

## System
- `GET /system/health` — Cek status hidup server (`{ status, uptimeSeconds, timestamp }`).
- `GET /system/info` — Metadata versi aplikasi & engine yang didukung.

## Authentication & Settings
- `POST /auth/login` — Autentikasi berbasis `config.json` (mendukung `allowNoPassword` untuk lokal, atau hash `scrypt`).
- `POST /auth/logout` — Menghapus cookie sesi.
- `GET /auth/me` — Mengembalikan status sesi & kebijakan autentikasi aktif.
- `GET /settings` & `PUT /settings` — Membaca dan memperbarui konfigurasi runtime (`storage/settings.json` & `config.json`).

## Connections & Database Operations
- `GET /connections` — Daftar profil koneksi (kredensial sensitif selalu disanitasi).
- `POST /connections` — Simpan profil koneksi baru (mendukung SSH Tunnel & Custom SSL CA/cert/key terenkripsi).
- `PUT /connections/:id` — Perbarui profil koneksi.
- `DELETE /connections/:id` — Putuskan koneksi, tutup SSH tunnel, dan hapus profil.
- `POST /connections/:id/test` — Uji koneksi + latensi (membuka SSH tunnel sementara bila aktif).
- `POST /connections/:id/connect` / `POST /connections/:id/disconnect` — Buka/tutup koneksi & tunnel persisten.
- `GET /connections/:id/databases` — Daftar database/schema/keyspace.
- `POST /connections/:id/databases` — Buat database baru (MySQL/MariaDB/PostgreSQL).
- `DELETE /connections/:id/databases/:dbName` — Hapus database dengan proteksi database sistem.
- `GET /connections/:id/tables` — Daftar tabel, view, collection, atau keyspace.
- `GET /connections/:id/tables/:table` — Detail kolom, index, foreign key, dan DDL.
- `GET /connections/:id/routines` — Daftar stored procedures, functions, dan triggers.
- `GET /connections/:id/collations` & `PUT /connections/:id/collation` — Inspeksi & ubah charset/collation.
- `POST /connections/:id/query` — Eksekusi kueri (`{ query, database?, limit?, timeoutMs?, queryId? }`).
- `POST /connections/:id/query/cancel` — Batalkan eksekusi kueri aktif (`{ queryId }`).
- `GET /connections/:id/query/history` — Riwayat kueri per koneksi.
- `GET /query-history` & `DELETE /query-history` — Riwayat kueri global tersimpan.

## Import & Export
- `POST /export` — Ekspor server-side ke `.sql`, `.xlsx` (multi-sheet), `.csv`, `.tsv`, `.json`, atau `.xml`.
- `POST /import/preview` — Pratinjau & parsing server-side untuk `.sql`, `.xlsx`/`.xls`, `.csv`, `.tsv`, atau `.json`.
- `POST /import` — Impor server-side untuk `.sql`, `.xlsx`/`.xls`, `.csv`, `.tsv`, atau `.json` hingga 10.000 baris per permintaan (batch 200 baris).

## Backup, Monitoring, Users & Plugins
- `GET /backup/capabilities`, `GET /backup`, `POST /backup`, `POST /backup/:id/restore`, `GET /backup/:id/download`, `DELETE /backup/:id`
- `GET /backup/schedules`, `POST /backup/schedules`, `PATCH /backup/schedules/:id`, `POST /backup/schedules/:id/run`, `DELETE /backup/schedules/:id`
- `GET /monitoring`, `GET /monitoring/stream` (SSE), `DELETE /monitoring/logs`
- `GET /ws/monitoring` (WebSocket) — Streaming snapshot CPU, RAM, sesi aktif, dan log real-time (`{ type: "snapshot", data }`).
- `GET /db-users`, `POST /db-users`, `PATCH /db-users/privileges`, `DELETE /db-users`
- `GET /plugins`, `PATCH /plugins/:id`, `POST /plugins`, `DELETE /plugins/:id`
- `GET /plugins/music-player/tracks`, `POST /plugins/music-player/tracks`, `GET /plugins/music-player/tracks/:filename` (`206 Partial Content` Range streaming), `DELETE /plugins/music-player/tracks/:filename`

---

## Kontrak Error, Header & Rate Limit
Seluruh respons error memakai envelope seragam:

```json
{
  "success": false,
  "code": "DATABASE_AUTH_FAILED",
  "message": "Kredensial database ditolak. Periksa username/password.",
  "details": { "cause": "Access denied for mysql://root:[REDACTED]@db.local" },
  "requestId": "req-12"
}
```

- **Kode error utama**: `VALIDATION_ERROR` (400, `details` berisi `path` + `message` per field Zod), `UNAUTHORIZED` (401), `CSRF_INVALID`/`FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `RATE_LIMITED` (429), `DATABASE_QUERY_FAILED` (400), `DATABASE_AUTH_FAILED` (502), `DATABASE_UNAVAILABLE` (503), `REQUEST_TIMEOUT` (504), `CONFIGURATION_ERROR`/`INTERNAL_SERVER_ERROR` (500).
- **Header keamanan** (semua respons): `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `X-DNS-Prefetch-Control`, `X-Permitted-Cross-Domain-Policies`, `Permissions-Policy`; plus `Cache-Control: no-store` untuk `/api/v1/*`.
- **Rate limit**: bucket `default` 600 permintaan/menit per IP dan `heavy` 120 permintaan/menit untuk `POST /connections/:id/query`, `GET /connections/:id/tables/*`, `/backup*`, `/export`, `/import*`, `/fs/*`, dan `/plugins/runtime/*`. Setiap respons membawa `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `X-RateLimit-Bucket`; penolakan berstatus `429` dengan `Retry-After`.
- **Redaksi**: pesan error dan `details.cause` selalu melewati `redactSecrets()`, sehingga password/token/URI kredensial/private key muncul sebagai `[REDACTED]`.

---

## Endpoint Kompatibilitas PRD §14 & Modul Baru
- `GET /connections/:id/query/history?limit=` — Riwayat query per koneksi (`meta.total` tersedia); dipakai `queryService.getHistory()` di web.
- `POST /connections/:id/query/history` — Pencatatan riwayat manual (`{ sqlText, database?, durationMs?, rowCount?, ok?, errorMessage? }`).
- `GET /connections/:id/databases/:database/metadata` — Ringkasan database (`tableCount`, `viewCount`, `tables[]`, `views[]`, `generatedAt`).
- `GET /connections/:id/tables/:table/columns?database=` — Kolom + `primaryKey`, `indexed`, `unique`, dan `primaryKey[]`.
- `GET /connections/:id/tables/:table/rows?database=&page=&pageSize=&sortBy=&sortDir=&search=` — Paginasi (maks `pageSize` 500), urut kolom tervalidasi, pencarian `LIKE` pada kolom teks. Respons menyertakan `rows`, `columns`, `totalRows`, `sql`, `durationMs`.
- `GET/POST /saved-queries`, `PATCH/DELETE /saved-queries/:id` — CRUD query tersimpan (`storage/saved-queries.json`), filter `connectionId`, `tag`, `search`.
- `POST /saved-queries/:id/run` — Eksekusi query tersimpan (`{ connectionId?, database?, limit?, timeoutMs? }`), mencatat ke riwayat query.
- `POST /connections/:id/schema-diff` — Bandingkan dua tabel (`{ source: { table, database? }, target: { table, database?, connectionId? } }`) dan dapatkan `columns.{added,removed,changed}`, `indexes`, `foreignKeys`, `ddlPreview[]`, `notes[]`.

### Observability
Setiap respons menyertakan `X-Request-Id` dan `X-Response-Time`; `reply.ok()`/`reply.fail()` menyeragamkan envelope `{ success, data, meta? }` dan envelope error.

---

## Table Editor (v0.25.0)
Semua endpoint memerlukan koneksi aktif dan hanya berlaku untuk engine SQL (`postgresql`, `mysql`, `mariadb`, `sqlite`); engine `mongodb`/`redis` ditolak `400`.

- `POST /connections/:id/tables/:table/rows` — Insert baris: `{ values: Record<string, string|number|boolean|null>, database? }`.
- `PATCH /connections/:id/tables/:table/rows` — Update baris: `{ key: Record<string, ...>, values: {...}, database? }` (`key` = primary key).
- `DELETE /connections/:id/tables/:table/rows` — Hapus baris (kunci dikirim di body).
- `POST /connections/:id/tables/:table/truncate` — Kosongkan tabel: `{ confirm: true, database? }` (SQLite → `DELETE FROM`).
- `POST /connections/:id/tables/:table/columns` — Tambah kolom: `{ name, dataType, nullable?, defaultValue?, database? }`.
- `PATCH /connections/:id/tables/:table/columns/:column` — Ubah tipe/nullability: `{ dataType?, nullable?, newName?, database? }`.
- `DELETE /connections/:id/tables/:table/columns/:column` — Hapus kolom (kolom terakhir ditolak `409`).

Setiap respons berbentuk `{ success: true, data: { sql, affectedRows } }` sehingga UI dapat menampilkan SQL yang benar-benar dijalankan. Identifier & literal di-quote sesuai dialek engine, kolom divalidasi terhadap metadata tabel, dan semua mutasi dicatat ke riwayat query.
