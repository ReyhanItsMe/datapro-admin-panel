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
