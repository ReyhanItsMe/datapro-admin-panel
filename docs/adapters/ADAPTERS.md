# Database Adapters & Connectivity

Setiap adapter di `packages/adapters/*` mengimplementasikan kontrak `DatabaseAdapter` dari `@datapro/contracts`.

## Engine yang Didukung

| Engine | Driver / Paket | Fitur Utama |
|---|---|---|
| **PostgreSQL** | `pg` | Schema/Table/FK/Index DDL, Routines & Triggers, Role & Privileges, `pg_dump` native backup, Custom TLS, SSH Tunnel |
| **MySQL & MariaDB** | `mysql2` | Database/Table/FK/Index DDL, Procedures/Functions/Triggers, User & Grant, `mysqldump` native backup, Custom TLS, SSH Tunnel |
| **SQLite** | `sql.js` | Embedded lokal tanpa daemon, SQLite File Browser, Trigger inspector, Backup/Restore aman, Boundary path check |
| **MongoDB** | `mongodb` | Collection browser, Document CRUD (JSON/BSON), Index inspection, `mongodump` native backup, Custom TLS, SSH Tunnel |
| **Redis** | `ioredis` | DB index `0–15`, Keyspace scan, Key value viewer/editor, Redis CLI runner, Custom TLS, SSH Tunnel |

## SSH Tunnel & Custom TLS
- **SSH Tunnel (`apps/server/src/services/sshTunnelService.ts`)**: Menggunakan `ssh2` untuk membuka port forwarding lokal `127.0.0.1:<ephemeralPort>` menuju `targetHost:targetPort` sebelum adapter terhubung.
- **Custom SSL (`ConnectionConfig.sslOptions`)**: Mendukung `ca`, `cert`, `key` (disimpan terenkripsi di vault), serta `rejectUnauthorized`.
