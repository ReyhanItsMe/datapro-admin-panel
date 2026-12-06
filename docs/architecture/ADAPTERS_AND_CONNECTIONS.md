# Database Contracts, Credential Vault & Adapters (`v0.15.0`)

Dokumen ini menjelaskan arsitektur kontrak adapter, enkripsi kredensial koneksi, dan seluruh implementasi adapter database pada DataPro Admin Panel (`SQLite`, `MySQL`, `MariaDB`, `PostgreSQL`, `MongoDB`, dan `Redis`). Sejak `v0.26.0`, MariaDB punya paket adapter sendiri.

## 1. Standar Kontrak (`@datapro/contracts`)
- Lokasi: `packages/contracts/src/index.ts`
- Mendefinisikan interface `DatabaseAdapter`:
  - `testConnection(config)`
  - `connect(config)` / `disconnect(connectionId)` / `isConnected(connectionId)`
  - `listDatabases(connectionId)` / `listTables(connectionId, database?)`
  - `getTableMetadata(connectionId, table, database?)`
  - `executeQuery(connectionId, query, options)` (`options.database?`, `options.limit?`, `options.timeoutMs?`)

## 2. Credential Vault (`@datapro/security`)
- Lokasi: `packages/security/src/credential-vault/credentialVault.ts`
- Menggunakan `AES-256-GCM` dengan kunci derivasi `SHA-256(blowfishSecret)` (`enc$v1$<iv>$<tag>$<cipher>`).
- Password profil koneksi yang disimpan ke `storage/connections.json` selalu dienkripsi dan tidak pernah dikembalikan dalam respons REST API (`hasPassword: boolean` saja).

## 3. Daftar Adapter Terimplementasi
- **SQLite (`@datapro/adapter-sqlite`)**: `packages/adapters/sqlite` (`sql.js` pure JS/WASM, baca/tulis file lokal + helper `createSqliteDatabaseFile`).
- **MySQL / TiDB (`@datapro/adapter-mysql`)**: `packages/adapters/mysql` (`mysql2/promise`, local & cloud/TiDB Cloud port `4000` dengan TLS `TLSv1.2+`, multi-database, `information_schema` + `SHOW INDEX`).
- **MariaDB (`@datapro/adapter-mariadb`)**: `packages/adapters/mariadb` — memakai protokol MySQL di atas `MysqlAdapter` dengan tambalan dialek MariaDB: opsi koneksi (`utf8mb4`, `dateStrings`, `multipleStatements: false`), pemetaan error `ER_*`/errno ke Bahasa Indonesia, deteksi versi (`5.5.5-10.11.6-MariaDB` → `MariaDB 10.11.6`), dan matriks kapabilitas (`RETURNING`, `SYSTEM VERSIONING`, tipe `JSON` asli, `sys` schema, atomic DDL). Detail: `docs/adapters/MARIADB_ADAPTER.md`.
- **PostgreSQL (`@datapro/adapter-postgresql`)**: `packages/adapters/postgresql` (`pg` pool per database, local & cloud Supabase/Neon/RDS, `pg_database`, multi-schema `information_schema`, `pg_index`, `referential_constraints`, `pg_total_relation_size`).
- **MongoDB (`@datapro/adapter-mongodb`)**: `packages/adapters/mongodb` (`mongodb` `MongoClient`, local & Atlas `mongodb+srv://`, koleksi, inferensi schema BSON, JSON MQL CRUD + `aggregate`, serta fallback `SELECT * FROM <collection>`).
- **Redis (`@datapro/adapter-redis`)**: `packages/adapters/redis` (`ioredis`, local & TLS Upstash/Redis Cloud, DB `db0`–`db15`, `SCAN` keyspace, CLI command runner `GET`/`SET`/`HGETALL`/`KEYS`/`DEL`/`INFO`, serta fallback `SELECT * FROM "all_keys"`).

## 4. API Endpoint Koneksi & Server File Browser
- **Koneksi (`apps/server/src/routes/connections.ts`):**
  - `GET /api/v1/connections`, `POST /api/v1/connections`, `PUT /api/v1/connections/:id`, `DELETE /api/v1/connections/:id`
  - `POST /api/v1/connections/:id/test`, `POST /api/v1/connections/:id/connect`, `POST /api/v1/connections/:id/disconnect`
  - `GET /api/v1/connections/:id/databases`
  - `GET /api/v1/connections/:id/tables?database=...`
  - `GET /api/v1/connections/:id/tables/:table?database=...`
  - `POST /api/v1/connections/:id/query` (menerima `{ query, database?, limit?, timeoutMs? }`)
- **Filesystem Browser (`apps/server/src/routes/filesystem.ts`):**
  - `GET /api/v1/fs/browse` & `POST /api/v1/fs/sqlite-create`
