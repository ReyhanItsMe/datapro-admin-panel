import type { DatabaseEngineId } from '@datapro/contracts'
import { supports } from './capabilities.js'

/** Dialek SQL untuk formatter/highlighter (`null` bila engine bukan SQL). */
export type SqlDialect = 'postgresql' | 'mysql' | 'mariadb' | 'sqlite'

/** Mode input editor kueri. */
export type QueryMode = 'sql' | 'json' | 'command'

export function sqlDialect(engine: string | undefined | null): SqlDialect | null {
  if (!supports(engine, 'structuredSql')) return null
  switch (engine) {
    case 'mysql':
      return 'mysql'
    case 'mariadb':
      return 'mariadb'
    case 'sqlite':
      return 'sqlite'
    case 'postgresql':
      return 'postgresql'
    default:
      return null
  }
}

export function queryMode(engine: string | undefined | null): QueryMode {
  if (supports(engine, 'jsonDocuments')) return 'json'
  if (supports(engine, 'keyValueCommands')) return 'command'
  return 'sql'
}

/** Label contoh kueri untuk placeholder editor. */
export function sampleQuery(engine: string | undefined | null): string {
  switch (queryMode(engine)) {
    case 'json':
      return '{ "collection": "users", "filter": {}, "limit": 20 }'
    case 'command':
      return 'KEYS *'
    default:
      return 'SELECT * FROM nama_tabel LIMIT 50;'
  }
}

export function engineIdsForMode(mode: QueryMode): DatabaseEngineId[] {
  return (['postgresql', 'mysql', 'mariadb', 'sqlite', 'mongodb', 'redis'] as DatabaseEngineId[]).filter(
    (engine) => queryMode(engine) === mode,
  )
}
