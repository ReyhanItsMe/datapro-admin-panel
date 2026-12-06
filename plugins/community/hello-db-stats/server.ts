import { PERMISSIONS } from '@datapro/plugin-sdk'
import { defineServerPlugin } from '@datapro/plugin-sdk/server'

export default defineServerPlugin({
  permissions: [
    PERMISSIONS.METADATA_READ,
    PERMISSIONS.STORAGE_PLUGIN,
    PERMISSIONS.MONITORING_WRITE,
    PERMISSIONS.UI_PANEL,
  ],
  routes: {
    'GET /summary': async (_req, ctx) => {
      const connections = await ctx.db.listConnections()
      const previousHits = Number((await ctx.storage.get('hits')) ?? 0)
      const hits = previousHits + 1

      await ctx.storage.set('hits', hits)
      await ctx.log('info', `Ringkasan koneksi dibaca (${connections.length} profil).`)

      return {
        pluginId: ctx.plugin.id,
        version: ctx.plugin.version,
        totalConnections: connections.length,
        connectedCount: connections.filter((conn) => conn.status === 'connected')
          .length,
        hits,
        connections,
      }
    },
    'POST /reset': async (_req, ctx) => {
      await ctx.storage.set('hits', 0)
      await ctx.log('info', 'Penghitung akses plugin direset.')
      return { hits: 0 }
    },
  },
})
