import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  HardDrive,
  Languages,
  MemoryStick,
  Plus,
  Search,
  Server,
  Terminal,
} from 'lucide-react'
import { CustomModal } from '../../components/dialogs/CustomModal'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { useQueryWorkspaceStore } from '../../features/query-workspace/queryWorkspaceStore'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import {
  explorerService,
  monitoringService,
  queryService,
} from '../../services/dataproService'
import { useAuthStore } from '../../stores/authStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useSidebarStore } from '../../stores/sidebarStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'
import type {
  MonitoringSnapshotDto,
  QueryHistoryRecordDto,
  ServerCollationInfoDto,
} from '../../types/api'

interface QueryActivityRow {
  id: string
  connection: string
  operation: string
  duration: string
  status: 'Sukses' | 'Error'
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hrs > 0) return `${hrs}j ${mins}m`
  if (mins > 0) return `${mins}m ${secs}d`
  return `${secs}d`
}

const activityFeatures = tableFeatures({})
const columnHelper = createColumnHelper<
  typeof activityFeatures,
  QueryActivityRow
>()

const activityColumns = columnHelper.columns([
  columnHelper.accessor('id', {
    header: 'WAKTU',
  }),
  columnHelper.accessor('connection', {
    header: 'KONEKSI',
  }),
  columnHelper.accessor('operation', {
    header: 'OPERASI',
    cell: (info) => (
      <span className="block max-w-md truncate font-mono text-xs">
        {info.getValue()}
      </span>
    ),
  }),
  columnHelper.accessor('duration', {
    header: 'DURASI',
  }),
  columnHelper.accessor('status', {
    header: 'STATUS',
    cell: (info) => {
      const value = info.getValue()
      return (
        <span
          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
            value === 'Sukses'
              ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
              : 'border border-red-300 text-red-600 dark:border-red-900/60 dark:text-red-400'
          }`}
        >
          {value}
        </span>
      )
    },
  }),
])

export function DashboardPage() {
  const user = useAuthStore((state) => state.user)
  const workspaceTitle = useSettingsStore(
    (state) => state.settings.workspaceTitle,
  )
  const selectedNodeLabel = useSidebarStore((state) => state.selectedNodeLabel)
  const selectedConnectionId = useSidebarStore(
    (state) => state.selectedConnectionId,
  )
  const preference = useThemeStore((state) => state.preference)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const pushToast = useToastStore((state) => state.pushToast)

  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const localHistory = useQueryWorkspaceStore((state) => state.history)

  const [remoteHistory, setRemoteHistory] = useState<QueryHistoryRecordDto[]>(
    [],
  )
  const [liveTelemetry, setLiveTelemetry] =
    useState<MonitoringSnapshotDto | null>(null)

  const connectedConnections = useMemo(
    () => connections.filter((c) => c.status === 'connected'),
    [connections],
  )

  const [manualServerId, setManualServerId] = useState('')
  const activeServerId = useMemo(() => {
    if (
      manualServerId &&
      connectedConnections.some((c) => c.id === manualServerId)
    ) {
      return manualServerId
    }
    if (
      selectedConnectionId &&
      connectedConnections.some((c) => c.id === selectedConnectionId)
    ) {
      return selectedConnectionId
    }
    return connectedConnections[0]?.id ?? ''
  }, [manualServerId, selectedConnectionId, connectedConnections])

  const [collationInfo, setCollationInfo] =
    useState<ServerCollationInfoDto | null>(null)
  const [collationModalOpen, setCollationModalOpen] = useState(false)
  const [collationFilter, setCollationFilter] = useState('')
  const [updatingCollation, setUpdatingCollation] = useState(false)

  useEffect(() => {
    void loadConnections()
    let cancelled = false
    queryService
      .listGlobalHistory()
      .then((list) => {
        if (!cancelled) setRemoteHistory(list)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [loadConnections])

  // Real-time SSE telemetry for CPU, RAM, Storage, Device & Runtime on Dashboard
  useEffect(() => {
    let closed = false
    const source = new EventSource(monitoringService.getStreamUrl(2000), {
      withCredentials: true,
    })
    const onSnapshot = (event: MessageEvent<string>) => {
      if (closed) return
      try {
        setLiveTelemetry(JSON.parse(event.data) as MonitoringSnapshotDto)
      } catch {
        // ignore parse failure
      }
    }
    source.addEventListener('snapshot', onSnapshot as EventListener)
    return () => {
      closed = true
      source.removeEventListener('snapshot', onSnapshot as EventListener)
      source.close()
    }
  }, [])

  const fetchCollationInfo = useCallback(async (connId: string) => {
    try {
      const info = await explorerService.getCollations(connId)
      setCollationInfo(info)
    } catch {
      setCollationInfo(null)
    }
  }, [])

  useEffect(() => {
    if (!activeServerId) return
    let cancelled = false
    explorerService
      .getCollations(activeServerId)
      .then((info) => {
        if (!cancelled) setCollationInfo(info)
      })
      .catch(() => {
        if (!cancelled) setCollationInfo(null)
      })
    return () => {
      cancelled = true
    }
  }, [activeServerId])

  const activeCollationInfo = activeServerId ? collationInfo : null

  const serverOptions: SelectOption<string>[] = useMemo(
    () =>
      connectedConnections.map((c) => ({
        value: c.id,
        label: `${c.name} (${c.engine.toUpperCase()})`,
        description: c.engine === 'sqlite' ? c.filePath : `${c.host}:${c.port}`,
        icon: Server,
      })),
    [connectedConnections],
  )

  const collationOptions: SelectOption<string>[] = useMemo(() => {
    if (!activeCollationInfo) return []
    const flat: SelectOption<string>[] = []
    for (const grp of activeCollationInfo.groups) {
      for (const item of grp.collations) {
        flat.push({
          value: item.name,
          label: item.name,
          description: `${grp.charset}${item.isDefault ? ' · bawaan' : ''}`,
        })
      }
    }
    return flat.slice(0, 120)
  }, [activeCollationInfo])

  const handleCollationChange = async (collationName: string) => {
    if (!activeServerId) return
    setUpdatingCollation(true)
    try {
      await explorerService.updateCollation(activeServerId, collationName)
      pushToast({
        title: `Penyortiran koneksi diubah ke ${collationName}`,
        variant: 'success',
      })
      await fetchCollationInfo(activeServerId)
      setCollationModalOpen(false)
    } catch (error) {
      pushToast({
        title: 'Gagal mengubah penyortiran koneksi',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setUpdatingCollation(false)
    }
  }

  const avgLatencyLabel = useMemo(() => {
    const measured = connections.filter((c) => c.latencyMs > 0)
    if (measured.length === 0) return '-'
    const avg = Math.round(
      measured.reduce((acc, item) => acc + item.latencyMs, 0) / measured.length,
    )
    return `${avg} ms`
  }, [connections])

  const mergedQueryCount =
    remoteHistory.length > 0 ? remoteHistory.length : localHistory.length

  const activityRows = useMemo<QueryActivityRow[]>(() => {
    if (remoteHistory.length > 0) {
      return remoteHistory.slice(0, 10).map((entry) => ({
        id: new Date(entry.executedAt).toLocaleTimeString('id-ID'),
        connection: entry.connectionName,
        operation: entry.sqlText,
        duration: `${entry.durationMs} ms`,
        status: entry.ok ? 'Sukses' : 'Error',
      }))
    }
    return localHistory.slice(0, 10).map((entry) => ({
      id: entry.executedAt,
      connection: entry.connectionName,
      operation: entry.sqlText,
      duration: `${entry.durationMs} ms`,
      status: entry.ok ? 'Sukses' : 'Error',
    }))
  }, [remoteHistory, localHistory])

  const table = useTable({
    features: activityFeatures,
    columns: activityColumns,
    data: activityRows,
  })

  const filteredCollationGroups = useMemo(() => {
    if (!activeCollationInfo) return []
    const q = collationFilter.trim().toLowerCase()
    if (!q) return activeCollationInfo.groups
    return activeCollationInfo.groups
      .map((grp) => ({
        ...grp,
        collations: grp.collations.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            grp.charset.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q),
        ),
      }))
      .filter((grp) => grp.collations.length > 0)
  }, [activeCollationInfo, collationFilter])

  const themeLabel =
    preference === 'system'
      ? `Device (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`
      : preference === 'dark'
        ? 'Mode Gelap'
        : 'Mode Terang'

  return (
    <AppShell title="Dashboard">
      {/* Welcome */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-300">
              {workspaceTitle || 'DataPro Workspace'}
            </span>
            {liveTelemetry ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live Telemetry
              </span>
            ) : null}
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl dark:text-white">
            Selamat datang kembali, {user.displayName}
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Objek aktif:{' '}
            <span className="font-mono text-xs text-neutral-800 dark:text-neutral-200">
              {selectedNodeLabel}
            </span>
          </p>
        </div>
      </div>

      {/* 4 Real KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Koneksi Aktif
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <Database className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {connectedConnections.length}
            </p>
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              {connections.length} tersimpan
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              CPU & RAM (Real-Time)
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <Cpu className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {liveTelemetry ? `${liveTelemetry.cpuPercent}%` : '-'}
            </p>
            <span className="truncate font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
              {liveTelemetry
                ? `${liveTelemetry.systemMemoryUsedMb}/${liveTelemetry.systemMemoryTotalMb} MB`
                : 'Memuat...'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Storage Terpakai
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <HardDrive className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {liveTelemetry
                ? `${liveTelemetry.storage.diskUsedPercent}%`
                : '-'}
            </p>
            <span className="truncate font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
              {liveTelemetry
                ? `App ${formatBytes(liveTelemetry.storage.storageUsedBytes)}`
                : 'Memuat...'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Query & Latensi
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {mergedQueryCount}
            </p>
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              Latensi {avgLatencyLabel}
            </span>
          </div>
        </div>
      </section>

      {/* phpMyAdmin-inspired Server Collation, Database Server Info & Live Device/Runtime Card */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Server Saat Ini & Penyortiran Koneksi
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Set karakter, kolasi server, dan informasi engine aktif
              </p>
            </div>
            {activeCollationInfo ? (
              <button
                type="button"
                onClick={() => setCollationModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <Languages className="h-3.5 w-3.5" />
                Set Karakter & Kolase
              </button>
            ) : null}
          </div>

          {connectedConnections.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 p-5 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              Hubungkan server database untuk mengatur penyortiran koneksi
              (collation) dan melihat detail engine.
            </div>
          ) : (
            <div className="space-y-3">
              <CustomSelect
                label="Server saat ini"
                value={activeServerId}
                onChange={setManualServerId}
                options={serverOptions}
              />

              {activeCollationInfo ? (
                <>
                  <CustomSelect
                    label="Penyortiran koneksi server"
                    value={activeCollationInfo.currentCollation}
                    onChange={(val) => void handleCollationChange(val)}
                    options={
                      collationOptions.length > 0
                        ? collationOptions
                        : [
                            {
                              value: activeCollationInfo.currentCollation,
                              label: activeCollationInfo.currentCollation,
                            },
                          ]
                    }
                    disabled={updatingCollation}
                  />

                  <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 text-xs sm:grid-cols-2 dark:border-neutral-800 dark:bg-[#171717]">
                    <div>
                      <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Jenis & Versi Server
                      </dt>
                      <dd className="mt-0.5 truncate font-medium text-neutral-950 dark:text-white">
                        {activeCollationInfo.engine.toUpperCase()} ·{' '}
                        {activeCollationInfo.serverVersion}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Host & Koneksi SSL
                      </dt>
                      <dd className="mt-0.5 truncate font-mono text-neutral-950 dark:text-white">
                        {activeCollationInfo.host}
                        {activeCollationInfo.port > 0
                          ? `:${activeCollationInfo.port}`
                          : ''}{' '}
                        · {activeCollationInfo.sslActive ? 'SSL Aktif' : 'Non-SSL'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Pengguna Aktif
                      </dt>
                      <dd className="mt-0.5 truncate font-mono text-neutral-950 dark:text-white">
                        {activeCollationInfo.serverUser}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Kumpulan Karakter Server
                      </dt>
                      <dd className="mt-0.5 truncate font-mono text-neutral-950 dark:text-white">
                        {activeCollationInfo.currentCharset} (
                        {activeCollationInfo.currentCollation})
                      </dd>
                    </div>
                  </dl>
                </>
              ) : null}
            </div>
          )}
        </div>

        {/* Live Runtime, Device, Storage, RAM & CPU Card */}
        <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Info Perangkat, Runtime & Resource (Real-Time)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Host yang menjalankan server API, storage, RAM, dan CPU aktif
              </p>
            </div>
            <Link
              to={ROUTES.MONITORING}
              className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Detail
            </Link>
          </div>

          {liveTelemetry ? (
            <div className="space-y-3 text-xs">
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 sm:grid-cols-2 dark:border-neutral-800 dark:bg-[#171717]">
                <div>
                  <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Perangkat Host
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-neutral-950 dark:text-white">
                    {liveTelemetry.device.hostname} ({liveTelemetry.device.osType}{' '}
                    {liveTelemetry.device.arch})
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Prosesor & Core
                  </dt>
                  <dd className="mt-0.5 truncate text-neutral-950 dark:text-white">
                    {liveTelemetry.device.cpuCores} core ·{' '}
                    {liveTelemetry.device.cpuModel}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Runtime Server
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-neutral-950 dark:text-white">
                    Node {liveTelemetry.runtime.nodeVersion} · V8{' '}
                    {liveTelemetry.runtime.v8Version.split('.').slice(0, 2).join('.')} ·
                    PID {liveTelemetry.runtime.pid}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Uptime & Heap Node
                  </dt>
                  <dd className="mt-0.5 truncate font-mono text-neutral-950 dark:text-white">
                    {formatUptime(liveTelemetry.runtime.uptimeSeconds)} · Heap{' '}
                    {liveTelemetry.runtime.heapUsedMb}/
                    {liveTelemetry.runtime.heapTotalMb} MB
                  </dd>
                </div>
              </dl>

              {/* RAM & Storage Real-Time Bars */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-neutral-700 dark:text-neutral-300">
                      <MemoryStick className="h-3.5 w-3.5" />
                      RAM Sistem
                    </span>
                    <span className="font-mono font-semibold text-neutral-950 dark:text-white">
                      {liveTelemetry.systemMemoryPercent}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                    <div
                      className="h-full bg-neutral-900 transition-all dark:bg-white"
                      style={{
                        width: `${Math.min(100, liveTelemetry.systemMemoryPercent)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                    {liveTelemetry.systemMemoryUsedMb} MB /{' '}
                    {liveTelemetry.systemMemoryTotalMb} MB (RSS{' '}
                    {liveTelemetry.memoryMb} MB)
                  </p>
                </div>

                <div className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-neutral-700 dark:text-neutral-300">
                      <HardDrive className="h-3.5 w-3.5" />
                      Disk & Storage DataPro
                    </span>
                    <span className="font-mono font-semibold text-neutral-950 dark:text-white">
                      {liveTelemetry.storage.diskUsedPercent}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                    <div
                      className="h-full bg-neutral-900 transition-all dark:bg-white"
                      style={{
                        width: `${Math.min(100, liveTelemetry.storage.diskUsedPercent)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                    Disk {formatBytes(liveTelemetry.storage.diskUsedBytes)} /{' '}
                    {formatBytes(liveTelemetry.storage.diskTotalBytes)} · Backup{' '}
                    {formatBytes(liveTelemetry.storage.backupsUsedBytes)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-neutral-200 p-6 text-center text-xs text-neutral-500 dark:border-neutral-800">
              Menghubungkan telemetry real-time...
            </div>
          )}
        </div>
      </section>

      {/* Connections & Quick Actions */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Ringkasan Koneksi
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Daftar profil koneksi nyata yang tersimpan di backend
              </p>
            </div>
            <Link
              to={ROUTES.CONNECTIONS}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Kelola
            </Link>
          </div>

          {connections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-200 p-6 text-center dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Belum ada profil koneksi tersimpan.
              </p>
              <Link
                to={ROUTES.CONNECTIONS}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Koneksi Pertama
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {connections.map((conn) => {
                const Icon = conn.engine === 'sqlite' ? HardDrive : Server
                const endpoint =
                  conn.engine === 'sqlite'
                    ? conn.filePath || '-'
                    : `${conn.host}:${conn.port}`
                return (
                  <div
                    key={conn.id}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-neutral-950 dark:text-white">
                          {conn.name}
                        </p>
                        <p className="truncate font-mono text-xs text-neutral-500 dark:text-neutral-400">
                          {conn.engine.toUpperCase()} · {endpoint}
                        </p>
                      </div>
                    </div>

                    <span className="ml-3 inline-flex shrink-0 items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          conn.status === 'connected'
                            ? 'bg-neutral-900 dark:bg-white'
                            : 'bg-neutral-300 dark:bg-neutral-600'
                        }`}
                      />
                      {conn.status === 'connected' ? 'Terhubung' : 'Terputus'}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div>
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Aksi Cepat
            </h3>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Navigasi dual-sidebar aktif (Kiri: DB Tree · Kanan: Fitur).
            </p>

            <div className="mt-4 space-y-2.5">
              <Link
                to={ROUTES.CONNECTIONS}
                className="flex w-full items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200 dark:hover:bg-[#1f1f1f]"
              >
                <span className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Buka Halaman Koneksi
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to={ROUTES.QUERY_WORKSPACE}
                className="flex w-full items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-left text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200 dark:hover:bg-[#1f1f1f]"
              >
                <span className="flex items-center gap-2">
                  <Terminal className="h-4 w-4" />
                  Buka Query Workspace
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to={ROUTES.SETTINGS}
                className="flex w-full items-center justify-between rounded-lg bg-neutral-950 px-3.5 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>Pengaturan Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-400">
            Tema mengikuti preferensi perangkat secara default (
            <span className="font-medium text-neutral-900 dark:text-white">
              {themeLabel}
            </span>
            ).
          </div>
        </div>
      </section>

      {/* Recent Query Activity Table */}
      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Aktivitas Query Terbaru
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Riwayat eksekusi query tersinkronisasi dari server & Query
              Workspace
            </p>
          </div>
        </div>

        {activityRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Belum ada query yang dieksekusi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr
                    key={group.id}
                    className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                  >
                    {group.headers.map((header) => (
                      <th key={header.id} className="px-5 py-3">
                        {header.isPlaceholder ? null : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-neutral-50 dark:hover:bg-[#171717]"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-5 py-3.5 text-xs text-neutral-700 dark:text-neutral-300"
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Set Karakter & Kolase Modal (phpMyAdmin reference) */}
      <CustomModal
        open={collationModalOpen}
        onClose={() => setCollationModalOpen(false)}
        title="Set Karakter dan Kolase"
        description={`Server: ${activeCollationInfo?.connectionName ?? '-'} (${activeCollationInfo?.currentCollation ?? '-'})`}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              value={collationFilter}
              onChange={(e) => setCollationFilter(e.target.value)}
              placeholder="Saring set karakter atau kolasi (mis. utf8mb4, latin1, NOCASE)..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-3 pl-9 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {filteredCollationGroups.map((group) => (
              <div
                key={group.charset}
                className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800"
              >
                <div className="border-b border-neutral-200 bg-neutral-50 px-3.5 py-2 dark:border-neutral-800 dark:bg-[#171717]">
                  <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                    {group.charset}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {group.description}
                  </p>
                </div>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {group.collations.map((item) => {
                    const active =
                      item.name === activeCollationInfo?.currentCollation
                    return (
                      <button
                        key={item.name}
                        type="button"
                        disabled={updatingCollation}
                        onClick={() => void handleCollationChange(item.name)}
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-xs transition hover:bg-neutral-50 dark:hover:bg-[#191919] ${
                          active ? 'bg-neutral-100 dark:bg-[#1d1d1d]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono font-medium text-neutral-950 dark:text-white">
                            {item.name}
                          </p>
                          <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                            {item.description}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.isDefault ? (
                            <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] font-medium dark:border-neutral-700">
                              bawaan
                            </span>
                          ) : null}
                          {active ? (
                            <span className="rounded bg-neutral-950 px-1.5 py-0.5 text-[10px] font-medium text-white dark:bg-white dark:text-neutral-950">
                              aktif
                            </span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </CustomModal>
    </AppShell>
  )
}
