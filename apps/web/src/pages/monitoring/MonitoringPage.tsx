import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Cpu,
  HardDrive,
  RefreshCw,
  Server,
  Terminal,
  XCircle,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { AppShell } from '../../layouts/AppShell'
import { useToastStore } from '../../stores/toastStore'

interface ActiveSessionItem {
  pid: number
  user: string
  connection: string
  state: 'active' | 'idle'
  query: string
  elapsed: string
}

interface ErrorLogItem {
  id: string
  level: 'ERROR' | 'WARN'
  source: string
  message: string
  time: string
}

type MonitoringTab = 'sessions' | 'logs'

const INITIAL_SESSIONS: ActiveSessionItem[] = [
  {
    pid: 4102,
    user: 'postgres',
    connection: 'Local PostgreSQL',
    state: 'active',
    query: 'SELECT * FROM users ORDER BY created_at DESC',
    elapsed: '11 ms',
  },
  {
    pid: 4118,
    user: 'root',
    connection: 'Local MySQL 8',
    state: 'idle',
    query: 'SHOW TABLE STATUS',
    elapsed: '2 s',
  },
  {
    pid: 4195,
    user: 'local',
    connection: 'App Local SQLite',
    state: 'active',
    query: 'PRAGMA table_info(connections)',
    elapsed: '3 ms',
  },
]

const ERROR_LOGS: ErrorLogItem[] = [
  {
    id: 'LOG-01',
    level: 'WARN',
    source: 'adapter-mariadb',
    message: 'Connection MariaDB Dev idle timeout reached; pool recycled.',
    time: '14:05:12',
  },
  {
    id: 'LOG-02',
    level: 'ERROR',
    source: 'query-engine',
    message: 'relation "tabel_tidak_ditemukan" does not exist (42P01).',
    time: '14:01:44',
  },
]

const MONITORING_TABS = [
  { id: 'sessions', label: 'Active Sessions', icon: Terminal },
  { id: 'logs', label: 'Error Logs', icon: AlertTriangle },
] as const

const LOG_LEVEL_OPTIONS: SelectOption<'ALL' | 'ERROR' | 'WARN'>[] = [
  { value: 'ALL', label: 'Semua Level' },
  { value: 'ERROR', label: 'ERROR saja' },
  { value: 'WARN', label: 'WARN saja' },
]

export function MonitoringPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const [tab, setTab] = useState<MonitoringTab>('sessions')
  const [sessions, setSessions] =
    useState<ActiveSessionItem[]>(INITIAL_SESSIONS)
  const [logLevel, setLogLevel] = useState<'ALL' | 'ERROR' | 'WARN'>('ALL')
  const [killTarget, setKillTarget] = useState<ActiveSessionItem | null>(null)
  const [cpuLoad, setCpuLoad] = useState(18)
  const [memUsage, setMemUsage] = useState(34)

  const filteredLogs = useMemo(() => {
    if (logLevel === 'ALL') return ERROR_LOGS
    return ERROR_LOGS.filter((l) => l.level === logLevel)
  }, [logLevel])

  const handleRefreshMetrics = () => {
    setCpuLoad(Math.floor(12 + Math.random() * 20))
    setMemUsage(Math.floor(28 + Math.random() * 18))
    pushToast({ title: 'Metrik performa diperbarui', variant: 'info' })
  }

  return (
    <AppShell title="Monitoring">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            System & Database Monitoring
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Pantau status koneksi, sesi aktif, metrik resource, dan log error.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshMetrics}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan Metrik
        </button>
      </div>

      {/* Metrics Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>CPU Engine Load</span>
            <Cpu className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {cpuLoad}%
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className="h-full bg-neutral-950 transition-all dark:bg-white"
              style={{ width: `${cpuLoad}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Memory Footprint</span>
            <HardDrive className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {memUsage}%
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className="h-full bg-neutral-950 transition-all dark:bg-white"
              style={{ width: `${memUsage}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Sesi Aktif</span>
            <Activity className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-neutral-950 dark:text-white">
            {sessions.length}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            Bind lokal 127.0.0.1:8080
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 p-4 sm:flex-row sm:items-center dark:border-neutral-800">
          <CustomTabs
            layoutId="monitoring-tabs"
            items={MONITORING_TABS}
            activeId={tab}
            onChange={setTab}
          />

          {tab === 'logs' ? (
            <CustomSelect
              value={logLevel}
              onChange={setLogLevel}
              options={LOG_LEVEL_OPTIONS}
              className="sm:w-44"
            />
          ) : null}
        </div>

        {tab === 'sessions' ? (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {sessions.length === 0 ? (
              <p className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Tidak ada sesi aktif.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.pid}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-neutral-950 dark:text-white">
                        PID {s.pid}
                      </span>
                      <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
                        <Server className="h-3 w-3" />
                        {s.connection} ({s.user})
                      </span>
                      <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] font-medium uppercase dark:border-neutral-800">
                        {s.state}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-neutral-600 dark:text-neutral-300">
                      {s.query}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                      {s.elapsed}
                    </span>
                    <button
                      type="button"
                      onClick={() => setKillTarget(s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Akhiri
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {filteredLogs.map((log) => (
              <div key={log.id} className="px-5 py-4">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      log.level === 'ERROR'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                        : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    {log.level}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                    {log.source} · {log.time}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-xs text-neutral-800 dark:text-neutral-200">
                  {log.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(killTarget)}
        onClose={() => setKillTarget(null)}
        onConfirm={() => {
          if (killTarget) {
            setSessions((prev) => prev.filter((s) => s.pid !== killTarget.pid))
            pushToast({
              title: `Sesi PID ${killTarget.pid} dihentikan`,
              variant: 'info',
            })
          }
        }}
        title="Hentikan Sesi Database"
        description={`Akhiri proses query PID ${killTarget?.pid ?? ''} pada ${killTarget?.connection ?? ''}?`}
        confirmLabel="Hentikan Sesi"
      />
    </AppShell>
  )
}
