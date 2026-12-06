import type { DatabaseEngineId } from '@datapro/contracts'

/**
 * Nilai awal form koneksi per engine.
 *
 * Dulu blok ini hidup di `ConnectionsPage.tsx` sebagai rantai `engine === '…'`
 * bertingkat untuk port, host, database, username, dan ketersediaan SSH.
 */

export type ConnectionAuthMode = 'local' | 'password' | 'optional'

export interface ConnectionDefaults {
  host: string
  port: number
  database: string
  username: string
  /** Engine berbasis file (SQLite) — field host/port disembunyikan. */
  requiresFilePath: boolean
  supportsSsh: boolean
  supportsSsl: boolean
  authMode: ConnectionAuthMode
}

export const CONNECTION_DEFAULTS: Record<DatabaseEngineId, ConnectionDefaults> = {
  sqlite: {
    host: 'localhost',
    port: 0,
    database: 'main',
    username: 'local',
    requiresFilePath: true,
    supportsSsh: false,
    supportsSsl: false,
    authMode: 'local',
  },
  postgresql: {
    host: '127.0.0.1',
    port: 5432,
    database: 'postgres',
    username: 'postgres',
    requiresFilePath: false,
    supportsSsh: true,
    supportsSsl: true,
    authMode: 'password',
  },
  mysql: {
    host: '127.0.0.1',
    port: 3306,
    database: '',
    username: 'root',
    requiresFilePath: false,
    supportsSsh: true,
    supportsSsl: true,
    authMode: 'password',
  },
  mariadb: {
    host: '127.0.0.1',
    port: 3306,
    database: '',
    username: 'root',
    requiresFilePath: false,
    supportsSsh: true,
    supportsSsl: true,
    authMode: 'password',
  },
  mongodb: {
    host: '127.0.0.1',
    port: 27017,
    database: 'test',
    username: '',
    requiresFilePath: false,
    supportsSsh: true,
    supportsSsl: true,
    authMode: 'optional',
  },
  redis: {
    host: '127.0.0.1',
    port: 6379,
    database: '0',
    username: '',
    requiresFilePath: false,
    supportsSsh: true,
    supportsSsl: false,
    authMode: 'optional',
  },
}

export function connectionDefaultsFor(engine: DatabaseEngineId): ConnectionDefaults {
  return CONNECTION_DEFAULTS[engine]
}

const PLACEHOLDER_DATABASES = new Set(['', 'main', '0'])

export interface ConnectionFormValues {
  host: string
  port: string | number
  database: string
  username: string
}

/**
 * Hitung ulang nilai form saat pengguna mengganti engine, dengan tetap
 * menghormati isian manual yang sudah diketik (kecuali nilai itu jelas milik
 * engine sebelumnya — mis. `main` milik SQLite atau `0` milik Redis).
 */
export function applyEngineDefaults(
  engine: DatabaseEngineId,
  previous: Partial<ConnectionFormValues> = {},
): ConnectionFormValues {
  const defaults = connectionDefaultsFor(engine)
  const previousHost = (previous.host ?? '').trim()
  const previousDatabase = (previous.database ?? '').trim()

  const host = defaults.requiresFilePath
    ? defaults.host
    : previousHost && previousHost !== 'localhost'
      ? previousHost
      : defaults.host

  // Database: pertahankan isian pengguna, tapi buang placeholder milik engine
  // sebelumnya (`main` dari SQLite, `0` dari Redis, string kosong).
  const database =
    engine === 'sqlite' || engine === 'redis'
      ? defaults.database
      : PLACEHOLDER_DATABASES.has(previousDatabase)
        ? defaults.database
        : previousDatabase

  return {
    host,
    port: defaults.port,
    database,
    username: defaults.username,
  }
}
