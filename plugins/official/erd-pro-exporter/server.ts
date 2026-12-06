interface ConnectionSummary {
  id: string
  name: string
  engine: string
  database: string
  status: string
}

interface QueryResult {
  rows: Array<Record<string, unknown>>
}

interface PluginContext {
  db: {
    listConnections: () => Promise<ConnectionSummary[]>
    query: (
      connectionId: string,
      sql: string,
      database?: string,
    ) => Promise<QueryResult>
  }
}

function sanitizeIdent(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^_+/, '') || 'table'
}

export default {
  routes: {
    'GET /overview': async (_req: unknown, ctx: PluginContext) => {
      const connections = await ctx.db.listConnections()
      const diagrams: Array<{
        connectionId: string
        connectionName: string
        engine: string
        tables: string[]
        mermaid: string
      }> = []

      for (const conn of connections) {
        if (conn.status !== 'connected') continue
        try {
          if (conn.engine === 'sqlite') {
            const tblRes = await ctx.db.query(
              conn.id,
              "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )
            const tables = tblRes.rows
              .map((r) => String(r.name ?? ''))
              .filter(Boolean)

            const lines = ['erDiagram']
            for (const table of tables.slice(0, 20)) {
              const safeTbl = sanitizeIdent(table)
              const colsRes = await ctx.db.query(
                conn.id,
                `PRAGMA table_info("${table.replace(/"/g, '""')}")`,
              )
              lines.push(`  ${safeTbl} {`)
              for (const col of colsRes.rows.slice(0, 12)) {
                const colType = sanitizeIdent(col.type || 'TEXT')
                const colName = sanitizeIdent(col.name)
                const pkTag = Number(col.pk) > 0 ? ' PK' : ''
                lines.push(`    ${colType} ${colName}${pkTag}`)
              }
              lines.push('  }')

              const fkRes = await ctx.db.query(
                conn.id,
                `PRAGMA foreign_key_list("${table.replace(/"/g, '""')}")`,
              )
              for (const fk of fkRes.rows) {
                const target = sanitizeIdent(fk.table)
                const fromCol = sanitizeIdent(fk.from)
                lines.push(`  ${target} ||--o{ ${safeTbl} : "${fromCol}"`)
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
              .map((r) => String(r.name ?? r.TABLE_NAME ?? ''))
              .filter(Boolean)
            const lines = ['erDiagram', ...tables.map((t) => `  ${sanitizeIdent(t)} {}`)]
            diagrams.push({
              connectionId: conn.id,
              connectionName: conn.name,
              engine: conn.engine,
              tables,
              mermaid: lines.join('\n'),
            })
          }
        } catch {
          // Skip connections that fail metadata inspection
        }
      }

      return {
        totalConnections: connections.length,
        connectedCount: connections.filter((c) => c.status === 'connected').length,
        diagrams,
      }
    },
  },
}
