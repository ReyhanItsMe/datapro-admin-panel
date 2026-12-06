interface ConnectionSummary {
  id: string
  name: string
  engine: string
  database: string
  status: string
}

interface PluginContext {
  plugin: {
    id: string
    name: string
    version: string
    permissions: string[]
  }
  log: (level: 'info' | 'warn' | 'error', message: string) => Promise<void>
  storage: {
    get: (key: string) => Promise<unknown>
    set: (key: string, value: unknown) => Promise<void>
  }
  db: {
    listConnections: () => Promise<ConnectionSummary[]>
  }
}

export default {
  routes: {
    'GET /summary': async (_req: unknown, ctx: PluginContext) => {
      const connections = await ctx.db.listConnections()
      const prevHits = Number((await ctx.storage.get('hits')) ?? 0)
      const nextHits = prevHits + 1
      await ctx.storage.set('hits', nextHits)
      await ctx.log('info', `Ringkasan koneksi dibaca (${connections.length} profil).`)

      return {
        pluginId: ctx.plugin.id,
        version: ctx.plugin.version,
        totalConnections: connections.length,
        connectedCount: connections.filter((c) => c.status === 'connected').length,
        hits: nextHits,
        connections,
      }
    },
  },
}
