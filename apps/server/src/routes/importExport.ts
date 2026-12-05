import type { FastifyInstance } from 'fastify'
import * as XLSX from 'xlsx'
import { z } from 'zod'
import type { RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { connectionService } from '../services/connectionService.js'

const exportSchema = z.object({
  connectionId: z.string().min(1),
  database: z.string().trim().optional(),
  tables: z.array(z.string().min(1)).min(1, 'Pilih minimal 1 tabel.'),
  format: z.enum(['sql', 'csv', 'tsv', 'json', 'xml', 'xlsx']),
  includeSchema: z.boolean().optional().default(true),
})

const importPreviewSchema = z
  .object({
    format: z.enum(['sql', 'csv', 'tsv', 'json', 'xlsx']),
    tableName: z.string().trim().optional(),
    sheetName: z.string().trim().optional(),
    content: z.string().optional(),
    contentBase64: z.string().optional(),
  })
  .refine((v) => Boolean(v.content?.trim() || v.contentBase64?.trim()), {
    message: 'Isi file import tidak boleh kosong.',
  })

const importSchema = z
  .object({
    connectionId: z.string().min(1),
    database: z.string().trim().optional(),
    format: z.enum(['sql', 'csv', 'tsv', 'json', 'xlsx']),
    tableName: z.string().trim().optional(),
    sheetName: z.string().trim().optional(),
    content: z.string().optional(),
    contentBase64: z.string().optional(),
  })
  .refine((v) => Boolean(v.content?.trim() || v.contentBase64?.trim()), {
    message: 'Isi file import tidak boleh kosong.',
  })

function quoteId(name: string, engine: string): string {
  const clean = name.replace(/[`"\]]/g, '')
  if (engine === 'mysql' || engine === 'mariadb') {
    return `\`${clean}\``
  }
  return `"${clean}"`
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function parseDelimitedRows(
  raw: string,
  delimiter: string,
): Array<Record<string, string>> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
  if (lines.length < 2) return []

  const splitLine = (line: string): string[] => {
    if (delimiter === '\t') return line.split('\t')
    const out: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i += 1
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur)
        cur = ''
      } else {
        cur += ch
      }
    }
    out.push(cur)
    return out
  }

  const headers = splitLine(lines[0]).map((h) => h.trim())
  const rows: Array<Record<string, string>> = []
  for (let i = 1; i < lines.length; i += 1) {
    const vals = splitLine(lines[i])
    const obj: Record<string, string> = {}
    headers.forEach((h, idx) => {
      if (h) obj[h] = vals[idx] ?? ''
    })
    rows.push(obj)
  }
  return rows
}

function parseJsonRows(
  raw: string,
  tableName?: string,
): Array<Record<string, unknown>> {
  const jsonParsed = JSON.parse(raw) as unknown
  if (Array.isArray(jsonParsed)) {
    return jsonParsed as Array<Record<string, unknown>>
  }
  if (jsonParsed && typeof jsonParsed === 'object') {
    const rec = jsonParsed as Record<string, unknown>
    if (tableName && Array.isArray(rec[tableName])) {
      return rec[tableName] as Array<Record<string, unknown>>
    }
    const firstArr = Object.values(rec).find((v) => Array.isArray(v))
    if (Array.isArray(firstArr)) {
      return firstArr as Array<Record<string, unknown>>
    }
  }
  return []
}

function parseXlsxRows(
  contentBase64: string,
  preferredSheet?: string,
): { sheets: string[]; activeSheet: string; rows: Array<Record<string, unknown>> } {
  const buf = Buffer.from(contentBase64, 'base64')
  const wb = XLSX.read(buf, { type: 'buffer' })
  const sheets = wb.SheetNames ?? []
  const activeSheet =
    preferredSheet && sheets.includes(preferredSheet)
      ? preferredSheet
      : sheets[0] ?? ''
  const sheet = activeSheet ? wb.Sheets[activeSheet] : undefined
  const rows = sheet
    ? (XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: null,
      }) as Array<Record<string, unknown>>)
    : []
  return { sheets, activeSheet, rows }
}

function sanitizeSheetName(name: string, usedNames: Set<string>): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, '_').trim() || 'Sheet'
  let candidate = cleaned.slice(0, 31)
  let counter = 1
  while (usedNames.has(candidate)) {
    const suffix = `_${counter}`
    candidate = `${cleaned.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`
    counter += 1
  }
  usedNames.add(candidate)
  return candidate
}

export function registerImportExportRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.post(
    '/api/v1/export',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = exportSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Permintaan export tidak valid.',
        })
      }

      const config = getConfig()
      try {
        const { adapter, record } = connectionService.getConnectedAdapter(
          config,
          parsed.data.connectionId,
        )

        const collected: Record<string, Array<Record<string, unknown>>> = {}
        const sqlBlocks: string[] = []

        for (const tableName of parsed.data.tables) {
          const meta = await adapter.getTableMetadata(
            record.id,
            tableName,
            parsed.data.database,
          )
          const qTable = quoteId(tableName, record.engine)
          if (parsed.data.includeSchema && meta.columns.length > 0) {
            const colsDef = meta.columns
              .map((c) => `  ${quoteId(c.name, record.engine)} ${c.dataType}`)
              .join(',\n')
            sqlBlocks.push(
              `CREATE TABLE IF NOT EXISTS ${qTable} (\n${colsDef}\n);\n`,
            )
          }

          const res = await adapter.executeQuery(
            record.id,
            `SELECT * FROM ${qTable} LIMIT 10000;`,
            { database: parsed.data.database, limit: 10000 },
          )
          collected[tableName] = res.rows
          if (parsed.data.format === 'sql') {
            for (const row of res.rows) {
              const cols = Object.keys(row)
                .map((c) => quoteId(c, record.engine))
                .join(', ')
              const vals = Object.values(row)
                .map((v) =>
                  v === null || v === undefined
                    ? 'NULL'
                    : typeof v === 'number' && Number.isFinite(v)
                      ? String(v)
                      : `'${String(v).replace(/'/g, "''")}'`,
                )
                .join(', ')
              sqlBlocks.push(
                `INSERT INTO ${qTable} (${cols}) VALUES (${vals});`,
              )
            }
          }
        }

        const filename = `datapro-export-${Date.now()}.${parsed.data.format}`

        if (parsed.data.format === 'xlsx') {
          const wb = XLSX.utils.book_new()
          const usedSheetNames = new Set<string>()
          for (const [tableName, tableRows] of Object.entries(collected)) {
            const sheet = XLSX.utils.json_to_sheet(
              tableRows.length > 0 ? tableRows : [{ info: 'Empty table' }],
            )
            XLSX.utils.book_append_sheet(
              wb,
              sheet,
              sanitizeSheetName(tableName, usedSheetNames),
            )
          }
          const buffer = XLSX.write(wb, {
            type: 'buffer',
            bookType: 'xlsx',
          }) as Buffer
          return reply
            .header(
              'Content-Type',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            )
            .header('Content-Disposition', `attachment; filename="${filename}"`)
            .send(buffer)
        }

        let body = ''
        let contentType = 'text/plain; charset=utf-8'
        if (parsed.data.format === 'json') {
          body = JSON.stringify(collected, null, 2)
          contentType = 'application/json; charset=utf-8'
        } else if (parsed.data.format === 'xml') {
          const parts = ['<?xml version="1.0" encoding="UTF-8"?>', '<database>']
          for (const [tableName, rows] of Object.entries(collected)) {
            parts.push(`  <table name="${escapeXml(tableName)}">`)
            for (const row of rows) {
              parts.push('    <row>')
              for (const [col, val] of Object.entries(row)) {
                parts.push(
                  `      <column name="${escapeXml(col)}">${escapeXml(val)}</column>`,
                )
              }
              parts.push('    </row>')
            }
            parts.push('  </table>')
          }
          parts.push('</database>')
          body = parts.join('\n')
          contentType = 'application/xml; charset=utf-8'
        } else if (
          parsed.data.format === 'csv' ||
          parsed.data.format === 'tsv'
        ) {
          const sep = parsed.data.format === 'csv' ? ',' : '\t'
          const parts: string[] = []
          for (const [tableName, rows] of Object.entries(collected)) {
            if (rows.length === 0) continue
            const cols = Object.keys(rows[0])
            parts.push(`# Table: ${tableName}`)
            parts.push(cols.join(sep))
            for (const row of rows) {
              parts.push(
                cols
                  .map((c) =>
                    parsed.data.format === 'csv'
                      ? JSON.stringify(row[c] ?? '')
                      : String(row[c] ?? ''),
                  )
                  .join(sep),
              )
            }
          }
          body = parts.join('\n')
          contentType =
            parsed.data.format === 'csv'
              ? 'text/csv; charset=utf-8'
              : 'text/tab-separated-values; charset=utf-8'
        } else {
          body = sqlBlocks.join('\n')
          contentType = 'application/sql; charset=utf-8'
        }

        return reply
          .header('Content-Type', contentType)
          .header('Content-Disposition', `attachment; filename="${filename}"`)
          .send(body)
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'EXPORT_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal mengekspor data dari server.',
        })
      }
    },
  )

  app.post(
    '/api/v1/import/preview',
    { preHandler: requireAuth, bodyLimit: 32 * 1024 * 1024 },
    async (request, reply) => {
      const parsed = importPreviewSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Permintaan preview tidak valid.',
        })
      }

      try {
        if (parsed.data.format === 'sql') {
          const lines = (parsed.data.content ?? '')
            .split(/\r?\n/)
            .filter((l) => l.trim() && !l.trim().startsWith('--'))
          return {
            success: true,
            data: {
              format: 'sql',
              rowCount: lines.length,
              columns: [],
              previewRows: [],
              sheets: [],
              activeSheet: '',
            },
          }
        }

        let rows: Array<Record<string, unknown>> = []
        let sheets: string[] = []
        let activeSheet = ''

        if (parsed.data.format === 'xlsx') {
          if (!parsed.data.contentBase64) {
            return reply.status(400).send({
              success: false,
              code: 'VALIDATION_ERROR',
              message: 'contentBase64 wajib diisi untuk file Excel.',
            })
          }
          const parsedXlsx = parseXlsxRows(
            parsed.data.contentBase64,
            parsed.data.sheetName,
          )
          rows = parsedXlsx.rows
          sheets = parsedXlsx.sheets
          activeSheet = parsedXlsx.activeSheet
        } else if (parsed.data.format === 'json') {
          rows = parseJsonRows(parsed.data.content ?? '', parsed.data.tableName)
        } else if (parsed.data.format === 'csv') {
          rows = parseDelimitedRows(parsed.data.content ?? '', ',')
        } else if (parsed.data.format === 'tsv') {
          rows = parseDelimitedRows(parsed.data.content ?? '', '\t')
        }

        const columns = rows[0] ? Object.keys(rows[0]) : []
        return {
          success: true,
          data: {
            format: parsed.data.format,
            rowCount: rows.length,
            columns,
            previewRows: rows.slice(0, 5),
            sheets,
            activeSheet,
          },
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'PREVIEW_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal mem-parsing file import di server.',
        })
      }
    },
  )

  app.post(
    '/api/v1/import',
    { preHandler: requireAuth, bodyLimit: 32 * 1024 * 1024 },
    async (request, reply) => {
      const parsed = importSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Permintaan import tidak valid.',
        })
      }

      const config = getConfig()
      try {
        const { adapter, record } = connectionService.getConnectedAdapter(
          config,
          parsed.data.connectionId,
        )

        if (parsed.data.format === 'sql') {
          const res = await adapter.executeQuery(
            record.id,
            parsed.data.content ?? '',
            { database: parsed.data.database },
          )
          return {
            success: true,
            data: {
              importedRows: res.rowCount,
              durationMs: res.durationMs,
            },
          }
        }

        if (!parsed.data.tableName) {
          return reply.status(400).send({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'tableName wajib diisi untuk import CSV/TSV/JSON/XLSX.',
          })
        }

        let rows: Array<Record<string, unknown>> = []
        if (parsed.data.format === 'xlsx') {
          if (!parsed.data.contentBase64) {
            return reply.status(400).send({
              success: false,
              code: 'VALIDATION_ERROR',
              message: 'contentBase64 wajib diisi untuk import Excel.',
            })
          }
          rows = parseXlsxRows(
            parsed.data.contentBase64,
            parsed.data.sheetName,
          ).rows
        } else if (parsed.data.format === 'json') {
          rows = parseJsonRows(
            parsed.data.content ?? '',
            parsed.data.tableName,
          )
        } else if (parsed.data.format === 'csv') {
          rows = parseDelimitedRows(parsed.data.content ?? '', ',')
        } else if (parsed.data.format === 'tsv') {
          rows = parseDelimitedRows(parsed.data.content ?? '', '\t')
        }

        if (rows.length === 0) {
          return reply.status(400).send({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Tidak ada baris valid untuk diimpor.',
          })
        }

        const qTable = quoteId(parsed.data.tableName, record.engine)
        const meta = await adapter.getTableMetadata(
          record.id,
          parsed.data.tableName,
          parsed.data.database,
        )
        const validCols =
          meta.columns.length > 0
            ? new Set(meta.columns.map((c) => c.name))
            : null

        const maxRows = rows.slice(0, 10_000)
        const batchSize = 200
        let totalDuration = 0
        for (let i = 0; i < maxRows.length; i += batchSize) {
          const chunk = maxRows.slice(i, i + batchSize)
          const sql = chunk
            .map((row) => {
              const keys = Object.keys(row).filter(
                (k) => !validCols || validCols.has(k),
              )
              if (keys.length === 0) return ''
              const cols = keys.map((k) => quoteId(k, record.engine)).join(', ')
              const vals = keys
                .map((k) => {
                  const v = row[k]
                  return v === null || v === undefined || v === ''
                    ? 'NULL'
                    : typeof v === 'number' && Number.isFinite(v)
                      ? String(v)
                      : `'${String(v).replace(/'/g, "''")}'`
                })
                .join(', ')
              return `INSERT INTO ${qTable} (${cols}) VALUES (${vals});`
            })
            .filter(Boolean)
            .join('\n')

          if (sql) {
            const res = await adapter.executeQuery(record.id, sql, {
              database: parsed.data.database,
            })
            totalDuration += res.durationMs
          }
        }

        return {
          success: true,
          data: {
            importedRows: maxRows.length,
            durationMs: totalDuration,
          },
        }
      } catch (error) {
        return reply.status(400).send({
          success: false,
          code: 'IMPORT_ERROR',
          message:
            error instanceof Error
              ? error.message
              : 'Gagal mengimpor data di server.',
        })
      }
    },
  )
}
