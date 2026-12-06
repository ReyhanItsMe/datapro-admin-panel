import { defineClientPlugin, getPluginHost } from '@datapro/plugin-sdk/client'
import {
  createBadge,
  createButton,
  createCard,
  createTable,
  createText,
  createUiContext,
} from '@datapro/ui'

interface ConnectionRow {
  id: string
  name: string
  engine: string
  database: string
  status: string
}

interface SummaryResponse {
  pluginId: string
  version: string
  totalConnections: number
  connectedCount: number
  hits: number
  connections: ConnectionRow[]
}

defineClientPlugin((root) => {
  const host = getPluginHost()
  const context = host.getContext()
  const ui = createUiContext({ theme: context.theme })

  root.textContent = ''

  const body = createText(ui, { text: 'Memuat statistik dari Worker/VM sandbox…' })

  const refresh = createButton(ui, {
    label: 'Refresh',
    icon: 'refresh',
    onClick: () => void renderSummary(),
  })

  const reset = createButton(ui, {
    label: 'Reset hit',
    variant: 'subtle',
    title: 'Menyetel ulang penghitung akses (butuh izin storage:plugin)',
    onClick: () => void resetHits(),
  })

  root.appendChild(
    createCard(ui, {
      title: 'DB Quick Stats',
      subtitle: 'Contoh plugin komunitas (server.ts + client.ts)',
      actions: [reset, refresh],
      children: [body],
    }),
  )

  async function renderSummary(): Promise<void> {
    body.textContent = 'Memuat…'
    try {
      const data = await host.api<SummaryResponse>('/summary')
      body.textContent = ''

      const stats = ui.document.createElement('div')
      stats.style.display = 'flex'
      stats.style.gap = ui.tokens.spaceXs
      stats.style.margin = `0 0 ${ui.tokens.spaceSm}`
      stats.appendChild(
        createBadge(ui, {
          label: `Koneksi: ${data.totalConnections}`,
          tone: 'accent',
        }),
      )
      stats.appendChild(
        createBadge(ui, {
          label: `Terhubung: ${data.connectedCount}`,
          tone: 'success',
        }),
      )
      stats.appendChild(
        createBadge(ui, { label: `Hit storage: ${data.hits}`, tone: 'neutral' }),
      )
      body.appendChild(stats)

      if (data.connections.length === 0) {
        body.appendChild(
          createText(ui, {
            text: 'Belum ada profil koneksi terdaftar.',
            muted: true,
          }),
        )
        return
      }

      body.appendChild(
        createTable(ui, {
          columns: ['Nama', 'Engine', 'Database', 'Status'],
          rows: data.connections.map((connection) => [
            connection.name,
            connection.engine.toUpperCase(),
            connection.database,
            connection.status,
          ]),
          emptyMessage: 'Belum ada profil koneksi terdaftar.',
        }),
      )
    } catch (error) {
      body.textContent =
        error instanceof Error ? error.message : 'Gagal memanggil API plugin.'
      host.toast('Gagal memuat statistik plugin', 'error')
    }
  }

  async function resetHits(): Promise<void> {
    try {
      await host.api('/reset', { method: 'POST', body: {} })
      host.toast('Penghitung hit direset', 'success')
      await renderSummary()
    } catch (error) {
      host.toast(
        error instanceof Error ? error.message : 'Gagal mereset penghitung.',
        'error',
      )
    }
  }

  void renderSummary()
})
