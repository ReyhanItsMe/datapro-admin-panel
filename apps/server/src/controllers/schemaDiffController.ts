import type {
  DatabaseColumnMeta,
  DatabaseEngineId,
  TableMetadata,
} from '@datapro/contracts'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { connectionService } from '../services/connectionService.js'
import {
  assertSqlEngine,
  quoteIdentifier,
  quoteQualifiedTable,
} from '../utils/sqlIdentifier.js'

const tableRefSchema = z.object({
  table: z.string().trim().min(1).max(128),
  database: z.string().trim().max(128).optional(),
})

const schemaDiffBodySchema = z.object({
  source: tableRefSchema,
  target: tableRefSchema.extend({
    connectionId: z.string().trim().max(120).optional(),
  }),
})

export interface ColumnChange {
  column: string
  before: DatabaseColumnMeta
  after: DatabaseColumnMeta
  fields: Array<'dataType' | 'nullable' | 'defaultValue' | 'key'>
}

export interface SchemaDiffResult {
  identical: boolean
  engine: { source: DatabaseEngineId; target: DatabaseEngineId; sameEngine: boolean }
  columns: {
    added: DatabaseColumnMeta[]
    removed: DatabaseColumnMeta[]
    changed: ColumnChange[]
  }
  indexes: { onlyInSource: string[]; onlyInTarget: string[] }
  foreignKeys: { onlyInSource: string[]; onlyInTarget: string[] }
  ddlPreview: string[]
  notes: string[]
}

function normalizeType(dataType: string): string {
  return dataType.trim().toLowerCase().replace(/\s+/g, ' ')
}

function columnEquals(a: DatabaseColumnMeta, b: DatabaseColumnMeta): boolean {
  return changedFields(a, b).length === 0
}

function changedFields(
  before: DatabaseColumnMeta,
  after: DatabaseColumnMeta,
): ColumnChange['fields'] {
  const fields: ColumnChange['fields'] = []
  if (normalizeType(before.dataType) !== normalizeType(after.dataType)) {
    fields.push('dataType')
  }
  if (before.nullable !== after.nullable) fields.push('nullable')
  if ((before.defaultValue ?? '') !== (after.defaultValue ?? '')) {
    fields.push('defaultValue')
  }
  if ((before.key ?? '') !== (after.key ?? '')) fields.push('key')
  return fields
}

function columnDefinitionSql(
  engine: DatabaseEngineId | string,
  column: DatabaseColumnMeta,
): string {
  const parts = [quoteIdentifier(engine, column.name), column.dataType]
  parts.push(column.nullable ? 'NULL' : 'NOT NULL')
  const defaultValue = column.defaultValue?.trim()
  if (defaultValue && defaultValue.toUpperCase() !== 'NULL') {
    parts.push(`DEFAULT ${defaultValue}`)
  }
  return parts.join(' ')
}

/**
 * Membandingkan metadata dua tabel dan menyusun pratinjau DDL.
 * Fungsi murni agar mudah diuji tanpa koneksi database.
 */
export function buildSchemaDiff(
  source: TableMetadata,
  target: TableMetadata,
  sourceEngine: DatabaseEngineId,
  targetEngine: DatabaseEngineId,
): SchemaDiffResult {
  const notes: string[] = []
  const sameEngine = sourceEngine === targetEngine

  if (!sameEngine) {
    notes.push(
      `Engine berbeda (${sourceEngine} → ${targetEngine}). Tipe data mungkin perlu disesuaikan manual.`,
    )
  }

  const targetColumns = new Map(target.columns.map((c) => [c.name, c]))
  const sourceColumns = new Map(source.columns.map((c) => [c.name, c]))

  const added = source.columns.filter((column) => !targetColumns.has(column.name))
  const removed = target.columns.filter((column) => !sourceColumns.has(column.name))
  const changed: ColumnChange[] = []
  for (const column of source.columns) {
    const counterpart = targetColumns.get(column.name)
    if (!counterpart || columnEquals(column, counterpart)) continue
    changed.push({
      column: column.name,
      before: counterpart,
      after: column,
      fields: changedFields(counterpart, column),
    })
  }

  const sourceIndexNames = source.indexes.map((index) => index.name)
  const targetIndexNames = target.indexes.map((index) => index.name)
  const onlyInSource = sourceIndexNames.filter((name) => !targetIndexNames.includes(name))
  const onlyInTarget = targetIndexNames.filter((name) => !sourceIndexNames.includes(name))

  const sourceFkNames = source.foreignKeys.map((fk) => fk.name)
  const targetFkNames = target.foreignKeys.map((fk) => fk.name)
  const fkOnlyInSource = sourceFkNames.filter((name) => !targetFkNames.includes(name))
  const fkOnlyInTarget = targetFkNames.filter((name) => !sourceFkNames.includes(name))

  const ddlPreview: string[] = []
  if (added.length > 0 || removed.length > 0 || changed.length > 0) {
    const engine = targetEngine
    // PostgreSQL tidak mengenal kualifikasi lintas database pada DDL;
    // MySQL/MariaDB memakai bentuk `database`.`table`.
    const tableRef =
      engine === 'mysql' || engine === 'mariadb'
        ? quoteQualifiedTable(engine, target.tableName, target.database)
        : quoteIdentifier(engine, target.tableName)
    const supportsAlter = targetEngine === 'mysql' || targetEngine === 'mariadb' ||
      targetEngine === 'postgresql' || targetEngine === 'sqlite'

    if (!supportsAlter) {
      notes.push(
        `Engine ${targetEngine} tidak mendukung ALTER TABLE terstruktur; ubah skema lewat editor query.`,
      )
    } else {
      for (const column of added) {
        ddlPreview.push(
          `ALTER TABLE ${tableRef} ADD COLUMN ${columnDefinitionSql(engine, column)};`,
        )
      }
      for (const column of removed) {
        ddlPreview.push(
          `ALTER TABLE ${tableRef} DROP COLUMN ${quoteIdentifier(engine, column.name)};`,
        )
      }
      for (const change of changed) {
        if (engine === 'postgresql') {
          if (change.fields.includes('dataType')) {
            ddlPreview.push(
              `ALTER TABLE ${tableRef} ALTER COLUMN ${quoteIdentifier(engine, change.column)} TYPE ${change.after.dataType};`,
            )
          }
          if (change.fields.includes('nullable')) {
            ddlPreview.push(
              `ALTER TABLE ${tableRef} ALTER COLUMN ${quoteIdentifier(engine, change.column)} ${change.after.nullable ? 'DROP NOT NULL' : 'SET NOT NULL'};`,
            )
          }
          if (change.fields.includes('defaultValue')) {
            const defaultValue = change.after.defaultValue?.trim()
            ddlPreview.push(
              `ALTER TABLE ${tableRef} ALTER COLUMN ${quoteIdentifier(engine, change.column)} ${
                defaultValue && defaultValue.toUpperCase() !== 'NULL'
                  ? `SET DEFAULT ${defaultValue}`
                  : 'DROP DEFAULT'
              };`,
            )
          }
        } else if (engine === 'mysql' || engine === 'mariadb') {
          ddlPreview.push(
            `ALTER TABLE ${tableRef} MODIFY COLUMN ${columnDefinitionSql(engine, change.after)};`,
          )
        } else {
          ddlPreview.push(
            `-- SQLite: ubah kolom ${change.column} memerlukan rebuild tabel (CREATE TABLE baru + INSERT SELECT).`,
          )
        }
      }
    }
  }

  if (onlyInSource.length > 0) {
    notes.push(
      `Indeks hanya ada di sumber: ${onlyInSource.join(', ')}. Buat manual bila perlu.`,
    )
  }
  if (onlyInTarget.length > 0) {
    notes.push(
      `Indeks hanya ada di target: ${onlyInTarget.join(', ')}. Tinjau sebelum menghapus.`,
    )
  }

  return {
    identical:
      added.length === 0 &&
      removed.length === 0 &&
      changed.length === 0 &&
      onlyInSource.length === 0 &&
      onlyInTarget.length === 0 &&
      fkOnlyInSource.length === 0 &&
      fkOnlyInTarget.length === 0,
    engine: { source: sourceEngine, target: targetEngine, sameEngine },
    columns: { added, removed, changed },
    indexes: { onlyInSource, onlyInTarget },
    foreignKeys: { onlyInSource: fkOnlyInSource, onlyInTarget: fkOnlyInTarget },
    ddlPreview,
    notes,
  }
}

/**
 * `POST /api/v1/connections/:id/schema-diff`
 * Membandingkan struktur tabel antar dua tabel — termasuk lintas koneksi —
 * dan mengembalikan pratinjau DDL (tidak dieksekusi).
 */
export function registerSchemaDiffController(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
): void {
  const requireAuth = createAuthPreHandler(getConfig)

  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/schema-diff',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = schemaDiffBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.fail(
          AppError.badRequest(
            parsed.error.issues[0]?.message ?? 'Permintaan schema diff tidak valid.',
          ),
        )
      }

      const config = getConfig()
      const sourceConnectionId = request.params.id
      const targetConnectionId = parsed.data.target.connectionId ?? sourceConnectionId

      const source = connectionService.getConnectedAdapter(config, sourceConnectionId)
      const target = connectionService.getConnectedAdapter(config, targetConnectionId)
      assertSqlEngine(source.record.engine)
      assertSqlEngine(target.record.engine)

      const [sourceMeta, targetMeta] = await Promise.all([
        source.adapter.getTableMetadata(
          sourceConnectionId,
          parsed.data.source.table,
          parsed.data.source.database,
        ),
        target.adapter.getTableMetadata(
          targetConnectionId,
          parsed.data.target.table,
          parsed.data.target.database,
        ),
      ])

      const diff = buildSchemaDiff(
        sourceMeta,
        targetMeta,
        source.record.engine,
        target.record.engine,
      )

      return reply.ok({
        source: {
          connectionId: sourceConnectionId,
          connectionName: source.record.name,
          database: sourceMeta.database,
          table: sourceMeta.tableName,
        },
        target: {
          connectionId: targetConnectionId,
          connectionName: target.record.name,
          database: targetMeta.database,
          table: targetMeta.tableName,
        },
        ...diff,
      })
    },
  )
}
