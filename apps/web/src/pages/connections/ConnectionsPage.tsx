import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Database,
  Edit3,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  HardDrive,
  KeyRound,
  Lock,
  Plug,
  PlugZap,
  Plus,
  Search,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import { SqliteFileBrowserModal } from '../../components/dialogs/SqliteFileBrowserModal'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import {
  connectionFormSchema,
  type ConnectionFormValues,
} from '../../features/connection-manager/connectionSchema'
import {
  useConnectionStore,
  type ConnectionEngine,
  type ConnectionGroup,
  type ConnectionProfile,
} from '../../features/connection-manager/connectionStore'
import { AppShell } from '../../layouts/AppShell'
import { ApiClientError } from '../../services/apiClient'
import { useToastStore } from '../../stores/toastStore'

type GroupFilter = 'all' | ConnectionGroup
type EngineFilter = 'all' | ConnectionEngine

const GROUP_TAB_ITEMS = [
  { id: 'all', label: 'Semua' },
  { id: 'Local', label: 'Local' },
  { id: 'Development', label: 'Development' },
  { id: 'Production', label: 'Production' },
] as const

const ENGINE_FILTER_OPTIONS: SelectOption<EngineFilter>[] = [
  { value: 'all', label: 'Semua Engine', icon: Database },
  { value: 'postgresql', label: 'PostgreSQL', icon: Server },
  { value: 'mysql', label: 'MySQL', icon: Server },
  { value: 'mariadb', label: 'MariaDB', icon: Server },
  { value: 'sqlite', label: 'SQLite', icon: HardDrive },
  { value: 'mongodb', label: 'MongoDB', icon: FileJson },
  { value: 'redis', label: 'Redis', icon: KeyRound },
]

const ENGINE_FORM_OPTIONS: SelectOption<ConnectionEngine>[] = [
  {
    value: 'postgresql',
    label: 'PostgreSQL',
    description: 'Default port 5432',
    icon: Server,
  },
  {
    value: 'mysql',
    label: 'MySQL',
    description: 'Default port 3306 (MySQL / TiDB)',
    icon: Server,
  },
  {
    value: 'mariadb',
    label: 'MariaDB',
    description: 'Default port 3306',
    icon: Server,
  },
  {
    value: 'sqlite',
    label: 'SQLite',
    description: 'File database lokal (.sqlite)',
    icon: HardDrive,
  },
  {
    value: 'mongodb',
    label: 'MongoDB',
    description: 'Default port 27017 / Atlas SRV',
    icon: FileJson,
  },
  {
    value: 'redis',
    label: 'Redis',
    description: 'Default port 6379 (Key-Value)',
    icon: KeyRound,
  },
]

const GROUP_FORM_OPTIONS: SelectOption<ConnectionGroup>[] = [
  { value: 'Local', label: 'Local' },
  { value: 'Development', label: 'Development' },
  { value: 'Production', label: 'Production' },
]

const DEFAULT_PORTS: Record<ConnectionEngine, string> = {
  postgresql: '5432',
  mysql: '3306',
  mariadb: '3306',
  mongodb: '27017',
  redis: '6379',
  sqlite: '-',
}

function createEmptyForm(): ConnectionFormValues {
  return {
    name: '',
    engine: 'postgresql',
    group: 'Local',
    host: '127.0.0.1',
    port: '5432',
    database: '',
    username: 'postgres',
    password: '',
    filePath: 'storage/local.sqlite',
    ssl: false,
    sslCa: '',
    sslCert: '',
    sslKey: '',
    sslRejectUnauthorized: true,
    sshEnabled: false,
    sshHost: '',
    sshPort: '22',
    sshUsername: 'root',
    sshAuthMethod: 'password',
    sshPassword: '',
    sshPrivateKey: '',
  }
}

export function ConnectionsPage() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const addConnection = useConnectionStore((state) => state.addConnection)
  const updateConnection = useConnectionStore((state) => state.updateConnection)
  const deleteConnection = useConnectionStore((state) => state.deleteConnection)
  const testConnection = useConnectionStore((state) => state.testConnection)
  const toggleConnect = useConnectionStore((state) => state.toggleConnect)
  const pushToast = useToastStore((state) => state.pushToast)

  const [search, setSearch] = useState('')
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all')
  const [engineFilter, setEngineFilter] = useState<EngineFilter>('all')
  const [testingId, setTestingId] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [fileBrowserOpen, setFileBrowserOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formValues, setFormValues] =
    useState<ConnectionFormValues>(createEmptyForm)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<ConnectionProfile | null>(
    null,
  )

  useEffect(() => {
    void loadConnections()
  }, [loadConnections])

  const filteredConnections = useMemo(() => {
    const query = search.trim().toLowerCase()
    return connections.filter((conn) => {
      if (groupFilter !== 'all' && conn.group !== groupFilter) return false
      if (engineFilter !== 'all' && conn.engine !== engineFilter) return false
      if (!query) return true
      return (
        conn.name.toLowerCase().includes(query) ||
        conn.database.toLowerCase().includes(query) ||
        conn.host.toLowerCase().includes(query)
      )
    })
  }, [connections, groupFilter, engineFilter, search])

  const connectedCount = connections.filter(
    (c) => c.status === 'connected',
  ).length
  const sslCount = connections.filter((c) => c.ssl).length

  const openCreateModal = () => {
    setEditingId(null)
    setFormValues(createEmptyForm())
    setFormErrors({})
    setShowPassword(false)
    setFormOpen(true)
  }

  const openEditModal = (conn: ConnectionProfile) => {
    setEditingId(conn.id)
    setFormValues({
      name: conn.name,
      engine: conn.engine,
      group: conn.group,
      host: conn.host,
      port: conn.port,
      database: conn.database,
      username: conn.username,
      password: '',
      filePath: conn.filePath ?? 'storage/local.sqlite',
      ssl: conn.ssl,
      sslCa: '',
      sslCert: '',
      sslKey: '',
      sslRejectUnauthorized: conn.sslRejectUnauthorized ?? true,
      sshEnabled: conn.sshEnabled ?? false,
      sshHost: conn.sshHost ?? '',
      sshPort: conn.sshPort ? String(conn.sshPort) : '22',
      sshUsername: conn.sshUsername ?? 'root',
      sshAuthMethod: conn.sshAuthMethod ?? 'password',
      sshPassword: '',
      sshPrivateKey: '',
    })
    setFormErrors({})
    setShowPassword(false)
    setFormOpen(true)
  }

  const handleEngineChange = (engine: ConnectionEngine) => {
    setFormValues((prev) => ({
      ...prev,
      engine,
      port: DEFAULT_PORTS[engine],
      host: engine === 'sqlite' ? 'localhost' : prev.host || '127.0.0.1',
      database:
        engine === 'sqlite'
          ? prev.database || 'main'
          : engine === 'redis'
            ? '0'
            : engine === 'mongodb'
              ? prev.database === 'main' || prev.database === '0' || !prev.database
                ? 'test'
                : prev.database
              : prev.database === 'main' || prev.database === '0'
                ? ''
                : prev.database,
      username:
        engine === 'sqlite'
          ? 'local'
          : engine === 'postgresql'
            ? 'postgres'
            : engine === 'mongodb' || engine === 'redis'
              ? ''
              : 'root',
    }))
  }

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const parsed = connectionFormSchema.safeParse(formValues)
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message
        }
      }
      setFormErrors(nextErrors)
      return
    }

    const data = parsed.data
    const payload = {
      name: data.name,
      engine: data.engine,
      group: data.group,
      host: data.engine === 'sqlite' ? 'localhost' : (data.host ?? '127.0.0.1'),
      port:
        data.engine === 'sqlite'
          ? 0
          : Number(data.port ?? DEFAULT_PORTS[data.engine]),
      database: data.database,
      username:
        data.engine === 'sqlite'
          ? 'local'
          : data.engine === 'mongodb' || data.engine === 'redis'
            ? (data.username ?? '')
            : (data.username ?? 'root'),
      password: data.password,
      filePath: data.engine === 'sqlite' ? data.filePath : undefined,
      ssl: data.ssl,
      sslCa: data.ssl && data.sslCa ? data.sslCa : undefined,
      sslCert: data.ssl && data.sslCert ? data.sslCert : undefined,
      sslKey: data.ssl && data.sslKey ? data.sslKey : undefined,
      sslRejectUnauthorized: data.ssl ? data.sslRejectUnauthorized : undefined,
      sshEnabled: data.engine === 'sqlite' ? false : Boolean(data.sshEnabled),
      sshHost: data.sshEnabled ? data.sshHost : undefined,
      sshPort: data.sshEnabled && data.sshPort ? Number(data.sshPort) : undefined,
      sshUsername: data.sshEnabled ? data.sshUsername : undefined,
      sshAuthMethod: data.sshEnabled ? data.sshAuthMethod : undefined,
      sshPassword:
        data.sshEnabled && data.sshPassword ? data.sshPassword : undefined,
      sshPrivateKey:
        data.sshEnabled && data.sshPrivateKey ? data.sshPrivateKey : undefined,
    }

    setSaving(true)
    try {
      if (editingId) {
        await updateConnection(editingId, payload)
        pushToast({
          title: 'Profil koneksi diperbarui',
          description: `${payload.name} (${payload.engine}) berhasil disimpan.`,
          variant: 'success',
        })
      } else {
        await addConnection(payload)
        pushToast({
          title: 'Koneksi baru ditambahkan',
          description: `${payload.name} disimpan aman di vault backend.`,
          variant: 'success',
        })
      }
      setFormOpen(false)
    } catch (error) {
      pushToast({
        title: 'Gagal menyimpan profil koneksi',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa koneksi server backend.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleTestConnection = async (conn: ConnectionProfile) => {
    setTestingId(conn.id)
    try {
      const res = await testConnection(conn.id)
      if (res.ok) {
        pushToast({
          title: `Test ${conn.name} berhasil (${res.latencyMs} ms)`,
          description: res.serverVersion
            ? `${res.serverVersion} · ${res.message}`
            : res.message,
          variant: 'success',
        })
      } else {
        pushToast({
          title: `Test ${conn.name} gagal`,
          description: res.message,
          variant: 'error',
        })
      }
    } catch (error) {
      pushToast({
        title: `Gagal menguji ${conn.name}`,
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Gagal menghubungi server.',
        variant: 'error',
      })
    } finally {
      setTestingId(null)
    }
  }

  const handleToggleConnect = async (conn: ConnectionProfile) => {
    setTogglingId(conn.id)
    try {
      const updated = await toggleConnect(conn.id)
      pushToast({
        title:
          updated.status === 'connected'
            ? `${conn.name} terhubung`
            : `${conn.name} diputuskan`,
        variant: updated.status === 'connected' ? 'success' : 'info',
      })
    } catch (error) {
      pushToast({
        title: `Gagal mengubah status ${conn.name}`,
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa file atau parameter koneksi.',
        variant: 'error',
      })
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <AppShell title="Koneksi">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Connection Manager
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Kelola profil koneksi SQL & file lokal dengan validasi dan enkripsi
            kredensial.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-fit items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <Plus className="h-4 w-4" />
          Tambah Koneksi
        </button>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Total Profil
          </p>
          <p className="mt-2 text-2xl font-semibold text-neutral-950 dark:text-white">
            {connections.length}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Sedang Terhubung
          </p>
          <p className="mt-2 text-2xl font-semibold text-neutral-950 dark:text-white">
            {connectedCount}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            TLS / SSL Aktif
          </p>
          <p className="mt-2 text-2xl font-semibold text-neutral-950 dark:text-white">
            {sslCount}
          </p>
        </div>
      </section>

      {/* Filter Bar (Custom Tabs + Custom Select + Search) */}
      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-neutral-800 dark:bg-[#121212]">
        <CustomTabs
          layoutId="connections-group-tabs"
          items={GROUP_TAB_ITEMS}
          activeId={groupFilter}
          onChange={setGroupFilter}
        />

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, host, database..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:placeholder:text-neutral-600 dark:focus:border-white"
            />
          </div>

          <CustomSelect
            value={engineFilter}
            onChange={setEngineFilter}
            options={ENGINE_FILTER_OPTIONS}
            className="w-full sm:w-44"
          />
        </div>
      </section>

      {/* Connection List */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredConnections.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center dark:border-neutral-800 dark:bg-[#121212]">
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Tidak ada profil koneksi yang sesuai filter.
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Ubah kata kunci pencarian atau tambah profil koneksi baru.
            </p>
          </div>
        ) : (
          filteredConnections.map((conn) => {
            const isConnected = conn.status === 'connected'
            const isTesting = testingId === conn.id

            return (
              <div
                key={conn.id}
                className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-300 dark:border-neutral-800 dark:bg-[#121212] dark:hover:border-neutral-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-800 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200">
                        {conn.engine === 'sqlite' ? (
                          <HardDrive className="h-4 w-4" />
                        ) : conn.engine === 'mongodb' ? (
                          <FileJson className="h-4 w-4" />
                        ) : conn.engine === 'redis' ? (
                          <KeyRound className="h-4 w-4" />
                        ) : (
                          <Server className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                            {conn.name}
                          </h3>
                          <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] font-medium uppercase dark:border-neutral-800 dark:text-neutral-300">
                            {conn.engine}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                          {conn.engine === 'sqlite'
                            ? conn.filePath
                            : `${conn.host}:${conn.port} · ${conn.database}`}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium ${
                        isConnected
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                          : 'border border-neutral-200 text-neutral-600 dark:border-neutral-800 dark:text-neutral-400'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isConnected
                            ? 'bg-white dark:bg-neutral-950'
                            : 'bg-neutral-400'
                        }`}
                      />
                      {isConnected ? 'Connected' : 'Disconnected'}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 dark:border-neutral-800 dark:bg-[#181818]">
                      Group: {conn.group}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 dark:border-neutral-800 dark:bg-[#181818]">
                      <ShieldCheck className="h-3 w-3" />
                      {conn.ssl
                        ? conn.hasCustomSsl
                          ? 'Custom TLS'
                          : 'SSL On'
                        : 'Local Plain'}
                    </span>
                    {conn.sshEnabled ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono dark:border-neutral-800 dark:bg-[#181818]">
                        SSH:{conn.sshHost}
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 dark:border-neutral-800 dark:bg-[#181818]">
                      <Activity className="h-3 w-3" />
                      {conn.latencyMs > 0 ? `${conn.latencyMs} ms` : '-'} ·{' '}
                      {conn.lastTestedAt}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={togglingId === conn.id}
                      onClick={() => void handleToggleConnect(conn)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    >
                      {isConnected ? (
                        <>
                          <PlugZap className="h-3.5 w-3.5" />
                          {togglingId === conn.id ? 'Memutus...' : 'Putus'}
                        </>
                      ) : (
                        <>
                          <Plug className="h-3.5 w-3.5" />
                          {togglingId === conn.id
                            ? 'Menghubungkan...'
                            : 'Hubungkan'}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isTesting}
                      onClick={() => void handleTestConnection(conn)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      {isTesting ? 'Menguji...' : 'Test'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(conn)}
                      aria-label={`Edit ${conn.name}`}
                      className="rounded-lg p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(conn)}
                      aria-label={`Hapus ${conn.name}`}
                      className="rounded-lg p-2 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </section>

      {/* Custom Create/Edit Modal */}
      <CustomModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Profil Koneksi' : 'Tambah Koneksi Baru'}
        description="Semua input divalidasi dengan Zod sebelum disimpan ke vault."
      >
        <form onSubmit={handleSave} noValidate className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Profil Koneksi
            </label>
            <input
              type="text"
              value={formValues.name}
              onChange={(e) =>
                setFormValues((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="Contoh: Staging PostgreSQL"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
            {formErrors.name ? (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                {formErrors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CustomSelect
              label="Database Engine"
              value={formValues.engine}
              onChange={handleEngineChange}
              options={ENGINE_FORM_OPTIONS}
            />
            <CustomSelect
              label="Group"
              value={formValues.group}
              onChange={(group) => setFormValues((prev) => ({ ...prev, group }))}
              options={GROUP_FORM_OPTIONS}
            />
          </div>

          {formValues.engine === 'sqlite' ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Path File SQLite
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formValues.filePath ?? ''}
                  onChange={(e) =>
                    setFormValues((prev) => ({
                      ...prev,
                      filePath: e.target.value,
                    }))
                  }
                  placeholder="storage/sqlite/database.sqlite"
                  className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                />
                <button
                  type="button"
                  onClick={() => setFileBrowserOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Jelajahi
                </button>
              </div>
              {formErrors.filePath ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {formErrors.filePath}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Host
                </label>
                <input
                  type="text"
                  value={formValues.host ?? ''}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, host: e.target.value }))
                  }
                  placeholder="127.0.0.1"
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                />
                {formErrors.host ? (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {formErrors.host}
                  </p>
                ) : null}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Port
                </label>
                <input
                  type="text"
                  value={formValues.port ?? ''}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, port: e.target.value }))
                  }
                  placeholder="5432"
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                />
                {formErrors.port ? (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {formErrors.port}
                  </p>
                ) : null}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {formValues.engine === 'redis'
                  ? 'Redis DB Index (0 - 15)'
                  : formValues.engine === 'sqlite'
                    ? 'Alias Database'
                    : 'Database'}
              </label>
              <input
                type="text"
                value={formValues.database}
                onChange={(e) =>
                  setFormValues((prev) => ({
                    ...prev,
                    database: e.target.value,
                  }))
                }
                placeholder={
                  formValues.engine === 'redis'
                    ? '0'
                    : formValues.engine === 'mongodb'
                      ? 'test'
                      : 'datapro_core'
                }
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
              />
              {formErrors.database ? (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {formErrors.database}
                </p>
              ) : null}
            </div>

            {formValues.engine !== 'sqlite' ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Username{' '}
                  {formValues.engine === 'mongodb' ||
                  formValues.engine === 'redis'
                    ? '(Opsional)'
                    : ''}
                </label>
                <input
                  type="text"
                  value={formValues.username ?? ''}
                  onChange={(e) =>
                    setFormValues((prev) => ({
                      ...prev,
                      username: e.target.value,
                    }))
                  }
                  placeholder={
                    formValues.engine === 'postgresql'
                      ? 'postgres'
                      : formValues.engine === 'mongodb' ||
                          formValues.engine === 'redis'
                        ? 'Kosongkan jika lokal tanpa auth'
                        : 'root'
                  }
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                />
                {formErrors.username ? (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {formErrors.username}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {formValues.engine !== 'sqlite' ? (
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                <Lock className="h-3 w-3" />
                Password (Terenkripsi at rest)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={formValues.password ?? ''}
                  onChange={(e) =>
                    setFormValues((prev) => ({
                      ...prev,
                      password: e.target.value,
                    }))
                  }
                  placeholder={
                    editingId
                      ? 'Biarkan kosong jika tidak berubah'
                      : 'Masukkan password'
                  }
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-9 pl-3 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {formValues.engine !== 'sqlite' ? (
            <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-[#151515]">
              <CustomSwitch
                checked={formValues.ssl}
                onChange={(ssl) => setFormValues((prev) => ({ ...prev, ssl }))}
                label="Aktifkan Koneksi TLS / SSL"
                description={
                  formValues.engine === 'mysql' || formValues.engine === 'mariadb'
                    ? 'Wajib aktif untuk TiDB Cloud (port 4000) & managed MySQL/MariaDB.'
                    : formValues.engine === 'mongodb'
                      ? 'Aktifkan untuk MongoDB Atlas (.mongodb.net) & koneksi TLS.'
                      : formValues.engine === 'redis'
                        ? 'Aktifkan untuk Upstash / Redis Cloud (TLS).'
                        : 'Direkomendasikan untuk server Development & Production (Supabase/Neon/RDS).'
                }
              />

              {formValues.ssl ? (
                <div className="space-y-2.5 border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
                  <CustomSwitch
                    checked={formValues.sslRejectUnauthorized ?? true}
                    onChange={(sslRejectUnauthorized) =>
                      setFormValues((prev) => ({
                        ...prev,
                        sslRejectUnauthorized,
                      }))
                    }
                    label="Verifikasi Sertifikat Server (rejectUnauthorized)"
                  />
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                      CA Certificate (PEM, opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={formValues.sslCa ?? ''}
                      onChange={(e) =>
                        setFormValues((prev) => ({
                          ...prev,
                          sslCa: e.target.value,
                        }))
                      }
                      placeholder="-----BEGIN CERTIFICATE-----"
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white dark:focus:border-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                        Client Cert (PEM, opsional)
                      </label>
                      <textarea
                        rows={2}
                        value={formValues.sslCert ?? ''}
                        onChange={(e) =>
                          setFormValues((prev) => ({
                            ...prev,
                            sslCert: e.target.value,
                          }))
                        }
                        placeholder="-----BEGIN CERTIFICATE-----"
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white dark:focus:border-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                        Client Key (PEM, terenkripsi)
                      </label>
                      <textarea
                        rows={2}
                        value={formValues.sslKey ?? ''}
                        onChange={(e) =>
                          setFormValues((prev) => ({
                            ...prev,
                            sslKey: e.target.value,
                          }))
                        }
                        placeholder="-----BEGIN PRIVATE KEY-----"
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white dark:focus:border-white"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
                <CustomSwitch
                  checked={formValues.sshEnabled ?? false}
                  onChange={(sshEnabled) =>
                    setFormValues((prev) => ({ ...prev, sshEnabled }))
                  }
                  label="Aktifkan SSH Tunnel (Bastion / Jump Host)"
                  description="Teruskan port database secara aman lewat koneksi SSH terenkripsi."
                />

                {formValues.sshEnabled ? (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                          SSH Host
                        </label>
                        <input
                          type="text"
                          value={formValues.sshHost ?? ''}
                          onChange={(e) =>
                            setFormValues((prev) => ({
                              ...prev,
                              sshHost: e.target.value,
                            }))
                          }
                          placeholder="bastion.example.com"
                          className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                          SSH Port
                        </label>
                        <input
                          type="text"
                          value={formValues.sshPort ?? '22'}
                          onChange={(e) =>
                            setFormValues((prev) => ({
                              ...prev,
                              sshPort: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                          SSH Username
                        </label>
                        <input
                          type="text"
                          value={formValues.sshUsername ?? ''}
                          onChange={(e) =>
                            setFormValues((prev) => ({
                              ...prev,
                              sshUsername: e.target.value,
                            }))
                          }
                          placeholder="ubuntu"
                          className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white"
                        />
                      </div>
                      <CustomSelect
                        label="Metode Autentikasi SSH"
                        value={formValues.sshAuthMethod ?? 'password'}
                        onChange={(sshAuthMethod) =>
                          setFormValues((prev) => ({
                            ...prev,
                            sshAuthMethod,
                          }))
                        }
                        options={[
                          { value: 'password', label: 'Password' },
                          { value: 'privateKey', label: 'Private Key (PEM)' },
                        ]}
                      />
                    </div>

                    {formValues.sshAuthMethod === 'privateKey' ? (
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                          SSH Private Key (PEM, terenkripsi)
                        </label>
                        <textarea
                          rows={3}
                          value={formValues.sshPrivateKey ?? ''}
                          onChange={(e) =>
                            setFormValues((prev) => ({
                              ...prev,
                              sshPrivateKey: e.target.value,
                            }))
                          }
                          placeholder={
                            editingId
                              ? 'Biarkan kosong jika tidak berubah'
                              : '-----BEGIN OPENSSH PRIVATE KEY-----'
                          }
                          className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                          SSH Password (terenkripsi)
                        </label>
                        <input
                          type="password"
                          value={formValues.sshPassword ?? ''}
                          onChange={(e) =>
                            setFormValues((prev) => ({
                              ...prev,
                              sshPassword: e.target.value,
                            }))
                          }
                          placeholder={
                            editingId
                              ? 'Biarkan kosong jika tidak berubah'
                              : 'Masukkan password SSH'
                          }
                          className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#1b1b1b] dark:text-white"
                        />
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {saving
                ? 'Menyimpan...'
                : editingId
                  ? 'Simpan Perubahan'
                  : 'Simpan Koneksi'}
            </button>
          </div>
        </form>
      </CustomModal>

      <SqliteFileBrowserModal
        open={fileBrowserOpen}
        onClose={() => setFileBrowserOpen(false)}
        onSelectPath={(selectedPath) => {
          setFormValues((prev) => ({
            ...prev,
            filePath: selectedPath,
            database: prev.database || 'main',
            name:
              prev.name ||
              selectedPath
                .split('/')
                .pop()
                ?.replace(/\.(sqlite3?|db3?)$/i, '') ||
              'Local SQLite',
          }))
        }}
      />

      {/* Custom Destructive Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteConnection(deleteTarget.id)
              .then(() => {
                pushToast({
                  title: 'Profil koneksi dihapus',
                  description: `${deleteTarget.name} telah dihapus dari daftar.`,
                  variant: 'info',
                })
              })
              .catch((error) => {
                pushToast({
                  title: 'Gagal menghapus koneksi',
                  description:
                    error instanceof ApiClientError
                      ? error.message
                      : 'Terjadi kesalahan saat menghapus.',
                  variant: 'error',
                })
              })
          }
        }}
        title="Hapus Profil Koneksi"
        description={`Yakin ingin menghapus profil "${deleteTarget?.name ?? ''}"? Kredensial tersimpan untuk profil ini juga akan dihapus.`}
        confirmLabel="Ya, Hapus"
      />
    </AppShell>
  )
}
