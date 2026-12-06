import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Cpu,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  Server,
  Terminal,
  Trash2,
} from 'lucide-react'
import { DataGrid } from '../../components/data-grid/DataGrid'
import type { DataGridColumn } from '../../components/data-grid/dataGridTypes'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { AppShell } from '../../layouts/AppShell'
import { monitoringService } from '../../services/dataproService'
import { useToastStore } from '../../stores/toastStore'
import type {
  MonitoringSessionEntryDto,
  MonitoringSnapshotDto,
} from '../../types/api'

type MonitoringTab = 'sessions' | 'logs'

interface MetricSample {
  cpuPercent: number
  memoryMb: number
  sampledAt: string
}

const MAX_HISTORY = 30

const MONITORING_TABS = [
  { id: 'sessions', label: 'Active Sessions', icon: Terminal },
  { id: 'logs', label: 'Event & Error Logs', icon: AlertTriangle },
] as const

const INTERVAL_OPTIONS: SelectOption<string>[] = [
  { value: '1000', label: '1 detik' },
  { value: '1500', label: '1.5 detik' },
  { value: '3000', label: '3 detik' },
  { value: '5000', label: '5 detik' },
]

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hrs > 0) return `${hrs}j ${mins}m`
  if (mins > 0) return `${mins}m ${secs}d`
  return `${secs}d`
}

function buildSparklinePoints(
  values: number[],
  width: number,
  height: number,
  maxVal: number,
): string {
  if (values.length === 0) return ''
  const safeMax = Math.max(1, maxVal)
  if (values.length === 1) {
    const y = height - (values[0] / safeMax) * (height - 8) - 4
    return `0,${y.toFixed(1)} ${width},${y.toFixed(1)}`
  }
  return values
    .map((val, idx) => {
      const x = (idx / (values.length - 1)) * width
      const clamped = Math.max(0, Math.min(safeMax, val))
      const y = height - (clamped / safeMax) * (height - 8) - 4
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

/** Kolom tabel sesi aktif (DataGrid bersama). */
const SESSION_COLUMNS: DataGridColumn<MonitoringSessionEntryDto>[] = [
  {
    id: 'connection',
    header: 'Koneksi',
    accessor: (session) => session.connectionName,
    render: (session) => (
      <span className="font-medium text-neutral-950 dark:text-white">
        {session.connectionName}{' '}
        <span className="ml-1 rounded border border-neutral-200 px-1 py-0.5 text-[10px] uppercase dark:border-neutral-800">
          {session.engine}
        </span>
      </span>
    ),
  },
  {
    id: 'sessionId',
    header: 'Session',
    accessor: (session) => session.sessionId,
    render: (session) => <span className="font-mono">{session.sessionId}</span>,
  },
  {
    id: 'user',
    header: 'User',
    accessor: (session) => session.user,
    render: (session) => <span className="font-mono">{session.user}</span>,
  },
  {
    id: 'database',
    header: 'Database',
    accessor: (session) => session.database,
    render: (session) => <span className="font-mono">{session.database}</span>,
  },
  {
    id: 'state',
    header: 'State',
    accessor: (session) => session.state,
  },
  {
    id: 'command',
    header: 'Query / Command',
    accessor: (session) => session.command,
    render: (session) => (
      <span className="block max-w-xs truncate font-mono text-neutral-600 dark:text-neutral-400">
        {session.command || '-'}
      </span>
    ),
  },
]

export function MonitoringPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const [snapshot, setSnapshot] = useState<MonitoringSnapshotDto | null>(null)
  const [history, setHistory] = useState<MetricSample[]>([])
  const [loading, setLoading] = useState(false)
  const [liveEnabled, setLiveEnabled] = useState(true)
  const [intervalMs, setIntervalMs] = useState('1500')
  const [streamStatus, setStreamStatus] = useState<
    'connecting' | 'live' | 'paused' | 'reconnecting'
  >('connecting')
  const [tab, setTab] = useState<MonitoringTab>('sessions')

  const pushSample = useCallback((data: MonitoringSnapshotDto) => {
    setSnapshot(data)
    setHistory((prev) => {
      const next = [
        ...prev,
        {
          cpuPercent: data.cpuPercent,
          memoryMb: data.memoryMb,
          sampledAt: data.sampledAt,
        },
      ]
      return next.length > MAX_HISTORY
        ? next.slice(next.length - MAX_HISTORY)
        : next
    })
  }, [])

  const refreshManual = useCallback(async () => {
    setLoading(true)
    try {
      const data = await monitoringService.getSnapshot()
      pushSample(data)
    } catch {
      // ignore error
    } finally {
      setLoading(false)
    }
  }, [pushSample])

  useEffect(() => {
    if (!liveEnabled) return

    let closed = false
    let ws: WebSocket | null = null
    let source: EventSource | null = null
    let openedWs = false

    const startSseFallback = () => {
      if (closed || source) return
      source = new EventSource(
        monitoringService.getStreamUrl(Number(intervalMs)),
        { withCredentials: true },
      )
      const onSnapshot = (event: MessageEvent<string>) => {
        if (closed) return
        try {
          const parsed = JSON.parse(event.data) as MonitoringSnapshotDto
          setStreamStatus('live')
          pushSample(parsed)
        } catch {
          // ignore malformed chunk
        }
      }
      source.addEventListener('snapshot', onSnapshot as EventListener)
      source.onopen = () => {
        if (!closed) setStreamStatus('live')
      }
      source.onerror = () => {
        if (!closed) setStreamStatus('reconnecting')
      }
    }

    try {
      ws = new WebSocket(monitoringService.getWsUrl(Number(intervalMs)))
      ws.onopen = () => {
        openedWs = true
        if (!closed) setStreamStatus('live')
      }
      ws.onmessage = (event) => {
        if (closed) return
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string
            data?: MonitoringSnapshotDto
          }
          if (msg.type === 'snapshot' && msg.data) {
            setStreamStatus('live')
            pushSample(msg.data)
          }
        } catch {
          // ignore malformed frame
        }
      }
      ws.onerror = () => {
        if (!closed && !openedWs) {
          startSseFallback()
        }
      }
      ws.onclose = () => {
        if (!closed && !openedWs) {
          startSseFallback()
        } else if (!closed) {
          setStreamStatus('reconnecting')
        }
      }
    } catch {
      startSseFallback()
    }

    return () => {
      closed = true
      if (ws) {
        ws.close()
      }
      if (source) {
        source.close()
      }
    }
  }, [liveEnabled, intervalMs, pushSample])

  const handleClearLogs = async () => {
    try {
      await monitoringService.clearLogs()
      setSnapshot((prev) => (prev ? { ...prev, logs: [] } : prev))
      pushToast({ title: 'Log monitoring dibersihkan', variant: 'info' })
    } catch {
      pushToast({ title: 'Gagal membersihkan log', variant: 'error' })
    }
  }

  const effectiveStatus = liveEnabled ? streamStatus : 'paused'
  const cpuValues = history.map((h) => h.cpuPercent)
  const memValues = history.map((h) => h.memoryMb)
  const maxMem = Math.max(64, ...memValues.map((m) => Math.ceil(m * 1.25)))

  return (
    <AppShell title="Monitoring">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              Monitoring Performa & Sesi
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                effectiveStatus === 'live'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : effectiveStatus === 'paused'
                    ? 'border-neutral-200 bg-neutral-100 text-neutral-600 dark:border-neutral-800 dark:bg-[#1a1a1a] dark:text-neutral-400'
                    : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  effectiveStatus === 'live'
                    ? 'animate-pulse bg-emerald-500'
                    : effectiveStatus === 'paused'
                      ? 'bg-neutral-400'
                      : 'animate-ping bg-amber-500'
                }`}
              />
              {effectiveStatus === 'live'
                ? 'LIVE SSE'
                : effectiveStatus === 'paused'
                  ? 'Dijeda'
                  : effectiveStatus === 'reconnecting'
                    ? 'Menyambung ulang...'
                    : 'Menghubungkan...'}
            </span>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Streaming metrik server, sesi database aktif, dan log operasional
            secara real-time
            {snapshot?.sampledAt
              ? ` · Pembaruan terakhir ${new Date(snapshot.sampledAt).toLocaleTimeString('id-ID')}`
              : ''}
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            value={intervalMs}
            onChange={setIntervalMs}
            options={INTERVAL_OPTIONS}
            className="w-28"
          />

          <button
            type="button"
            onClick={() => {
              setLiveEnabled((prev) => {
                const next = !prev
                setStreamStatus(next ? 'connecting' : 'paused')
                return next
              })
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {liveEnabled ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Jeda Live
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Lanjut Live
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void refreshManual()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            Segarkan
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>CPU Server / Load</span>
            <Cpu className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {snapshot ? `${snapshot.cpuPercent}%` : '-'}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            {snapshot ? `${snapshot.platform} · ${snapshot.nodeVersion}` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Memory Server (RSS)</span>
            <HardDrive className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {snapshot ? `${snapshot.memoryMb} MB` : '-'}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            {snapshot
              ? `OS: ${snapshot.systemMemoryUsedMb} / ${snapshot.systemMemoryTotalMb} MB`
              : ''}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Sesi DB Aktif</span>
            <Activity className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {snapshot ? snapshot.activeSessions : '-'}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            {snapshot
              ? `${snapshot.connectedConnections} koneksi terhubung`
              : ''}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Uptime API</span>
            <Server className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {snapshot ? formatUptime(snapshot.uptimeSeconds) : '-'}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            {snapshot ? `${snapshot.totalConnections} profil tersimpan` : ''}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
            Perangkat (Host)
          </h3>
          {snapshot ? (
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">Hostname</dt>
                <dd className="truncate font-mono text-neutral-950 dark:text-white">
                  {snapshot.device.hostname}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">OS / Arch</dt>
                <dd className="truncate font-mono text-neutral-950 dark:text-white">
                  {snapshot.device.osType} {snapshot.device.osRelease} ({snapshot.device.arch})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">CPU</dt>
                <dd className="truncate text-neutral-950 dark:text-white">
                  {snapshot.device.cpuCores} core · {snapshot.device.cpuModel}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">Load Avg</dt>
                <dd className="font-mono text-neutral-950 dark:text-white">
                  {snapshot.device.loadAvg.join(' / ')}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-xs text-neutral-500">-</p>
          )}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
            Runtime API (Node / V8)
          </h3>
          {snapshot ? (
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">Node / V8</dt>
                <dd className="truncate font-mono text-neutral-950 dark:text-white">
                  {snapshot.runtime.nodeVersion} · V8{' '}
                  {snapshot.runtime.v8Version.split('.').slice(0, 2).join('.')}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">Process PID</dt>
                <dd className="font-mono text-neutral-950 dark:text-white">
                  {snapshot.runtime.pid}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">Heap Used / Total</dt>
                <dd className="font-mono text-neutral-950 dark:text-white">
                  {snapshot.runtime.heapUsedMb} MB / {snapshot.runtime.heapTotalMb} MB
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-neutral-500 dark:text-neutral-400">RSS / External</dt>
                <dd className="font-mono text-neutral-950 dark:text-white">
                  {snapshot.runtime.rssMb} MB / {snapshot.runtime.externalMb} MB
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-xs text-neutral-500">-</p>
          )}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Storage & Disk
            </h3>
            {snapshot ? (
              <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                {snapshot.storage.diskUsedPercent}%
              </span>
            ) : null}
          </div>
          {snapshot ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                <div
                  className="h-full bg-neutral-900 transition-all dark:bg-white"
                  style={{
                    width: `${Math.min(100, snapshot.storage.diskUsedPercent)}%`,
                  }}
                />
              </div>
              <dl className="space-y-1">
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500 dark:text-neutral-400">Disk Terpakai</dt>
                  <dd className="font-mono text-neutral-950 dark:text-white">
                    {(snapshot.storage.diskUsedBytes / (1024 * 1024 * 1024)).toFixed(2)} GB /{' '}
                    {(snapshot.storage.diskTotalBytes / (1024 * 1024 * 1024)).toFixed(2)} GB
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500 dark:text-neutral-400">DataPro Storage</dt>
                  <dd className="font-mono text-neutral-950 dark:text-white">
                    {(snapshot.storage.storageUsedBytes / (1024 * 1024)).toFixed(2)} MB
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500 dark:text-neutral-400">Backups / SQLite</dt>
                  <dd className="font-mono text-neutral-950 dark:text-white">
                    {(snapshot.storage.backupsUsedBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
                    {(snapshot.storage.sqliteUsedBytes / (1024 * 1024)).toFixed(2)} MB
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="mt-3 text-xs text-neutral-500">-</p>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Grafik CPU Real-Time ({history.length} sampel)
            </span>
            <span className="font-mono text-neutral-950 dark:text-white">
              {snapshot ? `${snapshot.cpuPercent}%` : '-'}
            </span>
          </div>
          <svg
            viewBox="0 0 320 64"
            className="h-16 w-full overflow-visible rounded-lg bg-neutral-50 dark:bg-[#171717]"
          >
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="text-neutral-900 dark:text-white"
              points={buildSparklinePoints(cpuValues, 320, 64, 100)}
            />
          </svg>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Grafik Memory RSS Real-Time ({history.length} sampel)
            </span>
            <span className="font-mono text-neutral-950 dark:text-white">
              {snapshot ? `${snapshot.memoryMb} MB` : '-'}
            </span>
          </div>
          <svg
            viewBox="0 0 320 64"
            className="h-16 w-full overflow-visible rounded-lg bg-neutral-50 dark:bg-[#171717]"
          >
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              className="text-neutral-900 dark:text-white"
              points={buildSparklinePoints(memValues, 320, 64, maxMem)}
            />
          </svg>
        </div>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 p-4 dark:border-neutral-800">
          <CustomTabs
            layoutId="monitoring-tabs"
            items={MONITORING_TABS}
            activeId={tab}
            onChange={setTab}
          />

          {tab === 'logs' && snapshot && snapshot.logs.length > 0 ? (
            <button
              type="button"
              onClick={() => void handleClearLogs()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bersihkan Log
            </button>
          ) : null}
        </div>

        {tab === 'sessions' ? (
          snapshot && snapshot.sessions.length > 0 ? (
            <div className="p-3">
              <DataGrid<MonitoringSessionEntryDto>
                columns={SESSION_COLUMNS}
                rows={snapshot.sessions}
                getRowId={(session, index) =>
                  `${session.connectionId}-${session.sessionId}-${index}`
                }
                density="compact"
                emptyTitle="Tidak ada sesi aktif"
              />
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Belum ada koneksi database yang terhubung untuk inspeksi sesi.
            </div>
          )
        ) : snapshot && snapshot.logs.length > 0 ? (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {snapshot.logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      log.level === 'error'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400'
                        : log.level === 'warn'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {log.level}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-500">
                    [{log.source}]
                  </span>
                  <span className="text-neutral-900 dark:text-neutral-100">
                    {log.message}
                  </span>
                </div>
                <span className="text-[11px] text-neutral-400">
                  {new Date(log.timestamp).toLocaleTimeString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Belum ada log event atau error tercatat pada sesi server ini.
          </div>
        )}
      </section>
    </AppShell>
  )
}
