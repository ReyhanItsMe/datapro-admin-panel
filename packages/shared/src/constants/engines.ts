import type { DatabaseEngineId } from '@datapro/contracts'

/** Engine SQL: mendukung identifier ber-quote, DDL, dan Table Editor. */
export const SQL_ENGINES = ['postgresql', 'mysql', 'mariadb', 'sqlite'] as const

/** Engine non-relasional: dipakai lewat query JSON/CLI, tanpa DDL tabel. */
export const NOSQL_ENGINES = ['mongodb', 'redis'] as const

/** Semua engine yang didukung aplikasi, urut sesuai tampilan UI. */
export const ENGINE_IDS: readonly DatabaseEngineId[] = [
  'postgresql',
  'mysql',
  'mariadb',
  'sqlite',
  'mongodb',
  'redis',
]

/** Label tampilan per engine (dipakai dialog koneksi & badge). */
export const ENGINE_LABELS: Record<DatabaseEngineId, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mariadb: 'MariaDB',
  sqlite: 'SQLite',
  mongodb: 'MongoDB',
  redis: 'Redis',
}

/** Port default per engine (dipakai sebagai nilai awal form koneksi). */
export const ENGINE_DEFAULT_PORTS: Record<DatabaseEngineId, number> = {
  postgresql: 5432,
  mysql: 3306,
  mariadb: 3306,
  sqlite: 0,
  mongodb: 27017,
  redis: 6379,
}

export function isSqlEngine(engine: string): engine is (typeof SQL_ENGINES)[number] {
  return (SQL_ENGINES as readonly string[]).includes(engine)
}

export function isNoSqlEngine(
  engine: string,
): engine is (typeof NOSQL_ENGINES)[number] {
  return (NOSQL_ENGINES as readonly string[]).includes(engine)
}

export function engineLabel(engine: string): string {
  return ENGINE_LABELS[engine as DatabaseEngineId] ?? engine
}
