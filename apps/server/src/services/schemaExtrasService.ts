import type { DatabaseEngineId } from '@datapro/contracts'
import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'
import { monitoringService } from './monitoringService.js'

export interface RoutineEntry {
  name: string
  type: 'PROCEDURE' | 'FUNCTION'
  returnType: string
  definition: string
}

export interface TriggerEntry {
  name: string
  table: string
  timing: string
  event: string
  statement: string
}

export interface RoutinesAndTriggersResult {
  engine: DatabaseEngineId
  database: string
  supported: boolean
  routines: RoutineEntry[]
  triggers: TriggerEntry[]
}

const PROTECTED_DATABASES = new Set([
  'mysql',
  'information_schema',
  'performance_schema',
  'sys',
  'postgres',
  'template0',
  'template1',
  'admin',
  'local',
  'config',
  'main',
])

function assertSafeDbName(name: string): string {
  const clean = name.trim()
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(clean)) {
    throw new Error(
      'Nama database hanya boleh berisi huruf, angka, dash (-), atau underscore (_), maks. 64 karakter.',
    )
  }
  return clean
}

export class SchemaExtrasService {
  async listRoutinesAndTriggers(
    config: RuntimeConfig,
    connectionId: string,
    database?: string,
  ): Promise<RoutinesAndTriggersResult> {
    const { record, adapter } = connectionService.getConnectedAdapter(
      config,
      connectionId,
    )
    const targetDb = database?.trim() || record.database || 'main'

    if (record.engine === 'mongodb' || record.engine === 'redis') {
      return {
        engine: record.engine,
        database: targetDb,
        supported: false,
        routines: [],
        triggers: [],
      }
    }

    if (record.engine === 'sqlite') {
      const trigRes = await adapter.executeQuery(
        record.id,
        `SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name;`,
        { database: targetDb, limit: 200 },
      )
      const triggers: TriggerEntry[] = trigRes.rows.map((r) => {
        const sqlText = String(r.sql ?? '')
        const timingMatch = /\b(BEFORE|AFTER|INSTEAD OF)\b/i.exec(sqlText)
        const eventMatch = /\b(INSERT|UPDATE|DELETE)\b/i.exec(sqlText)
        return {
          name: String(r.name ?? ''),
          table: String(r.tbl_name ?? ''),
          timing: timingMatch ? timingMatch[1].toUpperCase() : '-',
          event: eventMatch ? eventMatch[1].toUpperCase() : '-',
          statement: sqlText,
        }
      })
      return {
        engine: record.engine,
        database: targetDb,
        supported: true,
        routines: [],
        triggers,
      }
    }

    if (record.engine === 'mysql' || record.engine === 'mariadb') {
      const safeDbLit = `'${targetDb.replace(/'/g, "''")}'`
      const [routRes, trigRes] = await Promise.all([
        adapter.executeQuery(
          record.id,
          `SELECT ROUTINE_NAME AS name, ROUTINE_TYPE AS type, DATA_TYPE AS returnType, ROUTINE_DEFINITION AS definition
           FROM information_schema.ROUTINES
           WHERE ROUTINE_SCHEMA = ${safeDbLit}
           ORDER BY ROUTINE_NAME;`,
          { database: targetDb, limit: 200 },
        ),
        adapter.executeQuery(
          record.id,
          `SELECT TRIGGER_NAME AS name, EVENT_OBJECT_TABLE AS tbl, ACTION_TIMING AS timing, EVENT_MANIPULATION AS evt, ACTION_STATEMENT AS stmt
           FROM information_schema.TRIGGERS
           WHERE TRIGGER_SCHEMA = ${safeDbLit}
           ORDER BY TRIGGER_NAME;`,
          { database: targetDb, limit: 200 },
        ),
      ])

      return {
        engine: record.engine,
        database: targetDb,
        supported: true,
        routines: routRes.rows.map((r) => ({
          name: String(r.name ?? ''),
          type:
            String(r.type ?? '').toUpperCase() === 'FUNCTION'
              ? 'FUNCTION'
              : 'PROCEDURE',
          returnType: String(r.returnType ?? '-'),
          definition: String(r.definition ?? ''),
        })),
        triggers: trigRes.rows.map((r) => ({
          name: String(r.name ?? ''),
          table: String(r.tbl ?? ''),
          timing: String(r.timing ?? ''),
          event: String(r.evt ?? ''),
          statement: String(r.stmt ?? ''),
        })),
      }
    }

    // PostgreSQL
    const [routRes, trigRes] = await Promise.all([
      adapter.executeQuery(
        record.id,
        `SELECT routine_name AS name, routine_type AS type, data_type AS return_type, routine_definition AS definition
         FROM information_schema.routines
         WHERE routine_schema = 'public'
         ORDER BY routine_name;`,
        { database: targetDb, limit: 200 },
      ),
      adapter.executeQuery(
        record.id,
        `SELECT trigger_name AS name, event_object_table AS tbl, action_timing AS timing, event_manipulation AS evt, action_statement AS stmt
         FROM information_schema.triggers
         WHERE trigger_schema = 'public'
         ORDER BY trigger_name;`,
        { database: targetDb, limit: 200 },
      ),
    ])

    return {
      engine: record.engine,
      database: targetDb,
      supported: true,
      routines: routRes.rows.map((r) => ({
        name: String(r.name ?? ''),
        type:
          String(r.type ?? '').toUpperCase() === 'FUNCTION'
            ? 'FUNCTION'
            : 'PROCEDURE',
        returnType: String(r.return_type ?? '-'),
        definition: String(r.definition ?? ''),
      })),
      triggers: trigRes.rows.map((r) => ({
        name: String(r.name ?? ''),
        table: String(r.tbl ?? ''),
        timing: String(r.timing ?? ''),
        event: String(r.evt ?? ''),
        statement: String(r.stmt ?? ''),
      })),
    }
  }

  async createDatabase(
    config: RuntimeConfig,
    connectionId: string,
    input: { name: string; charset?: string; collation?: string },
  ): Promise<{ name: string }> {
    const { record, adapter } = connectionService.getConnectedAdapter(
      config,
      connectionId,
    )
    const dbName = assertSafeDbName(input.name)

    if (record.engine === 'sqlite') {
      throw new Error(
        'SQLite berbasis file lokal. Buat file database baru lewat halaman Connections.',
      )
    }
    if (record.engine === 'redis') {
      throw new Error('Redis menggunakan slot DB numerik (0-15).')
    }

    if (record.engine === 'mysql' || record.engine === 'mariadb') {
      const parts = [`CREATE DATABASE \`${dbName}\``]
      if (input.charset && /^[a-zA-Z0-9_]+$/.test(input.charset)) {
        parts.push(`CHARACTER SET ${input.charset}`)
      }
      if (input.collation && /^[a-zA-Z0-9_]+$/.test(input.collation)) {
        parts.push(`COLLATE ${input.collation}`)
      }
      await adapter.executeQuery(record.id, `${parts.join(' ')};`)
    } else if (record.engine === 'postgresql') {
      await adapter.executeQuery(record.id, `CREATE DATABASE "${dbName}";`)
    } else if (record.engine === 'mongodb') {
      await adapter.executeQuery(
        record.id,
        JSON.stringify({
          command: { create: '_datapro_init' },
        }),
        { database: dbName },
      )
    }

    monitoringService.recordLog(
      'info',
      'databases',
      `Database "${dbName}" dibuat pada koneksi ${record.name}.`,
    )
    return { name: dbName }
  }

  async dropDatabase(
    config: RuntimeConfig,
    connectionId: string,
    rawName: string,
  ): Promise<void> {
    const { record, adapter } = connectionService.getConnectedAdapter(
      config,
      connectionId,
    )
    const dbName = assertSafeDbName(rawName)
    if (PROTECTED_DATABASES.has(dbName.toLowerCase())) {
      throw new Error(`Database sistem "${dbName}" tidak diizinkan untuk dihapus.`)
    }

    if (record.engine === 'sqlite' || record.engine === 'redis') {
      throw new Error(
        `DROP DATABASE tidak didukung langsung untuk engine ${record.engine.toUpperCase()}.`,
      )
    }

    if (record.engine === 'mysql' || record.engine === 'mariadb') {
      await adapter.executeQuery(record.id, `DROP DATABASE \`${dbName}\`;`)
    } else if (record.engine === 'postgresql') {
      await adapter.executeQuery(record.id, `DROP DATABASE "${dbName}";`)
    } else if (record.engine === 'mongodb') {
      await adapter.executeQuery(
        record.id,
        JSON.stringify({ command: { dropDatabase: 1 } }),
        { database: dbName },
      )
    }

    monitoringService.recordLog(
      'warn',
      'databases',
      `Database "${dbName}" dihapus dari koneksi ${record.name}.`,
    )
  }
}

export const schemaExtrasService = new SchemaExtrasService()
