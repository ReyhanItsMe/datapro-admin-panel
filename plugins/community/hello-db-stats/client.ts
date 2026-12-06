interface HostSdk {
  getContext: () => {
    pluginId: string
    theme: 'light' | 'dark'
    permissions: string[]
  }
  api: (path: string, options?: { method?: string; body?: unknown }) => Promise<unknown>
  toast: (title: string, variant?: 'info' | 'success' | 'error') => void
  mount: (fn: (root: HTMLElement) => void) => void
}

declare const DataProPlugin: HostSdk

interface SummaryResponse {
  totalConnections: number
  connectedCount: number
  hits: number
  connections: Array<{
    id: string
    name: string
    engine: string
    database: string
    status: string
  }>
}

DataProPlugin.mount((root) => {
  const ctx = DataProPlugin.getContext()
  const isDark = ctx.theme === 'dark'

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
  title.textContent = 'DB Quick Stats (Sandboxed .ts)'
  title.style.fontSize = '13px'

  const refreshBtn = document.createElement('button')
  refreshBtn.textContent = 'Refresh'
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
  body.textContent = 'Memuat statistik dari Worker/VM sandbox...'
  root.appendChild(body)

  const renderSummary = async () => {
    body.textContent = 'Memuat...'
    try {
      const res = (await DataProPlugin.api('/summary')) as SummaryResponse
      body.textContent = ''

      const stats = document.createElement('p')
      stats.style.margin = '0 0 10px 0'
      stats.textContent = `Total Koneksi: ${res.totalConnections} · Terhubung: ${res.connectedCount} · Hit Storage: ${res.hits}`
      body.appendChild(stats)

      const list = document.createElement('ul')
      list.style.margin = '0'
      list.style.padding = '0'
      list.style.listStyle = 'none'

      for (const item of res.connections) {
        const li = document.createElement('li')
        li.style.padding = '8px 10px'
        li.style.marginBottom = '6px'
        li.style.borderRadius = '8px'
        li.style.border = isDark ? '1px solid #262626' : '1px solid #e5e5e5'
        li.textContent = `${item.name} (${item.engine.toUpperCase()}) — ${item.status}`
        list.appendChild(li)
      }

      if (res.connections.length === 0) {
        const empty = document.createElement('p')
        empty.style.opacity = '0.7'
        empty.textContent = 'Belum ada profil koneksi terdaftar.'
        body.appendChild(empty)
      } else {
        body.appendChild(list)
      }
    } catch (err) {
      body.textContent =
        err instanceof Error ? err.message : 'Gagal memanggil API plugin.'
      DataProPlugin.toast('Gagal memuat statistik plugin', 'error')
    }
  }

  refreshBtn.addEventListener('click', () => {
    void renderSummary()
  })

  void renderSummary()
})
