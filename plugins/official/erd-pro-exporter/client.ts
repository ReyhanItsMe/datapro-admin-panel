interface HostSdk {
  getContext: () => {
    pluginId: string
    theme: 'light' | 'dark'
  }
  api: (path: string) => Promise<unknown>
  toast: (title: string, variant?: 'info' | 'success' | 'error') => void
  mount: (fn: (root: HTMLElement) => void) => void
}

declare const DataProPlugin: HostSdk

interface OverviewPayload {
  totalConnections: number
  connectedCount: number
  diagrams: Array<{
    connectionId: string
    connectionName: string
    engine: string
    tables: string[]
    mermaid: string
  }>
}

DataProPlugin.mount((root) => {
  const { theme } = DataProPlugin.getContext()
  const isDark = theme === 'dark'

  root.style.fontFamily =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
  root.style.color = isDark ? '#f5f5f5' : '#111111'
  root.style.padding = '12px'

  const header = document.createElement('div')
  header.style.display = 'flex'
  header.style.justifyContent = 'space-between'
  header.style.alignItems = 'center'
  header.style.marginBottom = '12px'

  const title = document.createElement('strong')
  title.textContent = 'ERD & Schema Visualizer (.ts Official Plugin)'
  title.style.fontSize = '13px'

  const refreshBtn = document.createElement('button')
  refreshBtn.textContent = 'Muat Ulang ERD'
  refreshBtn.style.padding = '6px 12px'
  refreshBtn.style.borderRadius = '8px'
  refreshBtn.style.border = isDark ? '1px solid #333' : '1px solid #ddd'
  refreshBtn.style.background = isDark ? '#fff' : '#111'
  refreshBtn.style.color = isDark ? '#111' : '#fff'
  refreshBtn.style.fontSize = '11px'
  refreshBtn.style.cursor = 'pointer'

  header.appendChild(title)
  header.appendChild(refreshBtn)
  root.appendChild(header)

  const body = document.createElement('div')
  body.style.fontSize = '12px'
  root.appendChild(body)

  const load = async () => {
    body.textContent = 'Memindai relasi tabel dari koneksi aktif...'
    try {
      const res = (await DataProPlugin.api('/overview')) as OverviewPayload
      body.textContent = ''

      const summary = document.createElement('p')
      summary.style.margin = '0 0 10px 0'
      summary.textContent = `Koneksi aktif: ${res.connectedCount} / ${res.totalConnections}`
      body.appendChild(summary)

      if (res.diagrams.length === 0) {
        const hint = document.createElement('p')
        hint.style.opacity = '0.75'
        hint.textContent =
          'Belum ada koneksi SQL yang berstatus connected. Hubungkan database di menu Connections terlebih dahulu.'
        body.appendChild(hint)
        return
      }

      for (const item of res.diagrams) {
        const card = document.createElement('div')
        card.style.border = isDark ? '1px solid #262626' : '1px solid #e5e5e5'
        card.style.borderRadius = '10px'
        card.style.padding = '10px'
        card.style.marginBottom = '10px'

        const heading = document.createElement('div')
        heading.style.fontWeight = '600'
        heading.style.marginBottom = '6px'
        heading.textContent = `${item.connectionName} (${item.engine.toUpperCase()}) — ${item.tables.length} tabel`
        card.appendChild(heading)

        const pre = document.createElement('pre')
        pre.style.margin = '0'
        pre.style.padding = '8px'
        pre.style.borderRadius = '8px'
        pre.style.overflowX = 'auto'
        pre.style.fontSize = '11px'
        pre.style.background = isDark ? '#0d0d0d' : '#f7f7f7'
        pre.textContent = item.mermaid
        card.appendChild(pre)

        body.appendChild(card)
      }
    } catch (err) {
      body.textContent =
        err instanceof Error ? err.message : 'Gagal memuat ERD.'
      DataProPlugin.toast('Gagal memuat ERD plugin', 'error')
    }
  }

  refreshBtn.addEventListener('click', () => {
    void load()
  })

  void load()
})
