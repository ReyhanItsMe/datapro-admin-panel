import type { ConnectionConfig } from '@datapro/contracts'
import { buildMysqlConnectionOptions } from '@datapro/adapter-mysql'
import type { ConnectionOptions } from 'mysql2/promise'
import { MARIADB_DEFAULT_PORT } from './mariadbVersion.js'

/**
 * Opsi koneksi khusus MariaDB.
 *
 * Perbedaan yang penting dibanding MySQL:
 * - port default tetap 3306 (MariaDB tidak memakai port khusus),
 * - `dateStrings: true` supaya `DATETIME`/`TIMESTAMP` tidak digeser zona waktu
 *   oleh driver (MariaDB mengonversi TIMESTAMP memakai zona sesi),
 * - `charset: utf8mb4` agar emoji & karakter non-BMP aman,
 * - `foundRows` tidak diaktifkan supaya `affectedRows` mengikuti perilaku
 *   server apa adanya (dipakai Table Editor untuk menghitung baris terpengaruh).
 */
export function buildMariadbConnectionOptions(
  config: ConnectionConfig,
): ConnectionOptions {
  const base = buildMysqlConnectionOptions(config)

  return {
    ...base,
    port: config.port > 0 ? config.port : MARIADB_DEFAULT_PORT,
    charset: 'utf8mb4',
    dateStrings: true,
    timezone: 'Z',
    multipleStatements: false,
  }
}
