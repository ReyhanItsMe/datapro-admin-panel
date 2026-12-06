import type { PluginClientContext } from '@datapro/plugin-sdk/client'
import { callPluginApi, defineClientPlugin, getPluginHost } from '@datapro/plugin-sdk/client'
import {
  createBadge,
  createButton,
  createCard,
  createCodeBlock,
  createTable,
  createText,
  createUiContext,
} from '@datapro/ui'

interface DiagramRow {
  connectionId: string
  connectionName: string
  engine: string
  tables: string[]
  mermaid: string
}

interface OverviewPayload {
  totalConnections: number
  connectedCount: number
  diagrams: DiagramRow[]
}

defineClientPlugin((root) => {
  const host = getPluginHost()
  const context: PluginClientContext = host.getContext()
  const ui = createUiContext({ theme: context.theme })

  root.textContent = ''

  const body = createText(ui, { text: 'Memindai relasi tabel dari koneksi aktif…' })

  const refresh = createButton(ui, {
    label: 'Muat Ulang ERD',
    variant: 'ghost',
    icon: 'refresh',
    onClick: () => void load(),
  })

  root.appendChild(
    createCard(ui, {
      title: 'ERD & Schema Visualizer',
      subtitle: 'Relasi foreign key lintas dialek SQL',
      actions: [refresh],
      children: [body],
    }),
  )

  async function load(): Promise<void> {
    body.textContent = 'Memindai relasi tabel dari koneksi aktif…'
    try {
      const data = await callPluginApi<OverviewPayload>(host, '/overview')
      body.textContent = ''
      body.appendChild(
        createText(ui, {
          text: `Koneksi aktif: ${data.connectedCount} / ${data.totalConnections}`,
          muted: true,
        }),
      )

      if (data.diagrams.length === 0) {
        body.appendChild(
          createText(ui, {
            text: 'Belum ada koneksi SQL berstatus connected. Hubungkan database di halaman Connections lebih dulu.',
            muted: true,
          }),
        )
        return
      }

      for (const diagram of data.diagrams) {
        body.appendChild(
          createCard(ui, {
            title: `${diagram.connectionName} (${diagram.engine.toUpperCase()})`,
            actions: [
              createBadge(ui, {
                label: `${diagram.tables.length} tabel`,
                tone: 'accent',
              }),
            ],
            children: [
              createCodeBlock(ui, { code: diagram.mermaid }),
              createTable(ui, {
                columns: ['Tabel'],
                rows: diagram.tables.map((table) => [table]),
                emptyMessage: 'Tidak ada tabel publik.',
              }),
            ],
          }),
        )
      }
    } catch (error) {
      body.textContent =
        error instanceof Error ? error.message : 'Gagal memuat ERD.'
      host.toast('Gagal memuat ERD plugin', 'error')
    }
  }

  void load()
})
