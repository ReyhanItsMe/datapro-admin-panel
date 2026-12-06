import { defineServerPlugin } from '@datapro/plugin-sdk/server'
import { PERMISSIONS } from '@datapro/plugin-sdk'

interface DiagramRow {
  connectionId: string
  connectionName: string
  engine: string
  tables: string[]
  mermaid: string
}

function sanitizeIdent(raw: unknown): string {
  return (
    String(raw ?? '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^_+/, '') || 'table'
  )
}

function quoteSqlite(identifier: string): string {
  return identifier.replace(/"/g, '""')
}

export default defineServerPlugin({
  permissions: [PERMISSIONS.METADATA_READ, PERMISSIONS.UI_STRUCTURE_ERD],
  routes: {
    'GET /overview': async (_req, ctx) => {
      const connections = await ctx.db.listConnections()
      const diagrams: DiagramRow[] = []

      for (const conn of connections) {
        if (conn.status !== 'connected') continue
        try {
          if (conn.engine === 'sqlite') {
            const tblRes = await ctx.db.query(
              conn.id,
              "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )
            const tables = tblRes.rows
              .map((row) => String(row.name ?? ''))
              .filter(Boolean)

            const lines = ['erDiagram']
            for (const table of tables.slice(0, 20)) {
              const safeTable = sanitizeIdent(table)
              const colsRes = await ctx.db.query(
                conn.id,
                `PRAGMA table_info("${quoteSqlite(table)}")`,
              )
              lines.push(`  ${safeTable} {`)
              for (const col of colsRes.rows.slice(0, 12)) {
                const colType = sanitizeIdent(col.type || 'TEXT')
                const colName = sanitizeIdent(col.name)
                const pkTag = Number(col.pk) > 0 ? ' PK' : ''
                lines.push(`    ${colType} ${colName}${pkTag}`)
              }
              lines.push('  }')

              const fkRes = await ctx.db.query(
                conn.id,
                `PRAGMA foreign_key_list("${quoteSqlite(table)}")`,
              )
              for (const fk of fkRes.rows) {
                const target = sanitizeIdent(fk.table)
                const fromCol = sanitizeIdent(fk.from)
                lines.push(`  ${target} ||--o{ ${safeTable} : "${fromCol}"`)
              }
            }

            diagrams.push({
              connectionId: conn.id,
              connectionName: conn.name,
              engine: conn.engine,
              tables,
              mermaid: lines.join('\n'),
            })
          } else if (
            conn.engine === 'mysql' ||
            conn.engine === 'mariadb' ||
            conn.engine === 'postgresql'
          ) {
            const tblRes = await ctx.db.query(
              conn.id,
              "SELECT table_name AS name FROM information_schema.tables WHERE table_schema NOT IN ('information_schema','pg_catalog','mysql','performance_schema','sys') ORDER BY table_name LIMIT 30",
              conn.database,
            )
            const tables = tblRes.rows
              .map((row) => String(row.name ?? row.TABLE_NAME ?? ''))
              .filter(Boolean)
            const lines = [
              'erDiagram',
              ...tables.map((table) => `  ${sanitizeIdent(table)} {}`),
            ]
            diagrams.push({
              connectionId: conn.id,
              connectionName: conn.name,
              engine: conn.engine,
              tables,
              mermaid: lines.join('\n'),
            })
          }
        } catch (error) {
          // Koneksi yang gagal dibaca dilewati, tetapi alasannya tetap dicatat
          // ke log aplikasi supaya bisa ditelusuri.
          await ctx.log(
            'warn',
            `ERD: gagal membaca ${conn.name} — ${
              error instanceof Error ? error.message : 'error tidak diketahui'
            }`,
          )
        }
      }

      return {
        totalConnections: connections.length,
        connectedCount: connections.filter((conn) => conn.status === 'connected')
          .length,
        diagrams,
      }
    },
  },
})
