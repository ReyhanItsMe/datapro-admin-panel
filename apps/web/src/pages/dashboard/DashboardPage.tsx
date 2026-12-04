import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  HardDrive,
  Plus,
  Server,
  Terminal,
} from 'lucide-react'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { useAuthStore } from '../../stores/authStore'
import { useSidebarStore } from '../../stores/sidebarStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'

type TimeRange = 'today' | '7d' | '30d'

interface QueryActivityRow {
  id: string
  connection: string
  operation: string
  duration: string
  status: 'Sukses' | 'Peringatan'
}

interface ConnectionSummary {
  id: string
  name: string
  engine: 'MySQL' | 'PostgreSQL' | 'MariaDB' | 'SQLite'
  endpoint: string
  status: 'Connected' | 'Ready'
}

const DASHBOARD_STATS: Record<
  TimeRange,
  {
    activeConnections: number
    healthyDatabases: number
    queriesExecuted: string
    avgLatency: string
  }
> = {
  today: {
    activeConnections: 4,
    healthyDatabases: 6,
    queriesExecuted: '128',
    avgLatency: '14 ms',
  },
  '7d': {
    activeConnections: 4,
    healthyDatabases: 6,
    queriesExecuted: '842',
    avgLatency: '16 ms',
  },
  '30d': {
    activeConnections: 4,
    healthyDatabases: 6,
    queriesExecuted: '3.420',
    avgLatency: '15 ms',
  },
}

const SAMPLE_CONNECTIONS: ConnectionSummary[] = [
  {
    id: 'conn-pg',
    name: 'Local PostgreSQL',
    engine: 'PostgreSQL',
    endpoint: '127.0.0.1:5432',
    status: 'Connected',
  },
  {
    id: 'conn-mysql',
    name: 'Local MySQL 8',
    engine: 'MySQL',
    endpoint: '127.0.0.1:3306',
    status: 'Connected',
  },
  {
    id: 'conn-maria',
    name: 'MariaDB Dev',
    engine: 'MariaDB',
    endpoint: '127.0.0.1:3307',
    status: 'Ready',
  },
  {
    id: 'conn-sqlite',
    name: 'App Local SQLite',
    engine: 'SQLite',
    endpoint: 'storage/app.sqlite',
    status: 'Connected',
  },
]

const SAMPLE_ACTIVITIES: QueryActivityRow[] = [
  {
    id: 'QRY-108',
    connection: 'Local PostgreSQL',
    operation: 'SELECT * FROM users LIMIT 25',
    duration: '11 ms',
    status: 'Sukses',
  },
  {
    id: 'QRY-107',
    connection: 'Local MySQL 8',
    operation: 'SHOW TABLE STATUS',
    duration: '18 ms',
    status: 'Sukses',
  },
  {
    id: 'QRY-106',
    connection: 'App Local SQLite',
    operation: 'PRAGMA table_info(connections)',
    duration: '4 ms',
    status: 'Sukses',
  },
  {
    id: 'QRY-105',
    connection: 'MariaDB Dev',
    operation: 'EXPLAIN SELECT id FROM orders',
    duration: '29 ms',
    status: 'Peringatan',
  },
]

const activityFeatures = tableFeatures({})
const columnHelper = createColumnHelper<
  typeof activityFeatures,
  QueryActivityRow
>()

const activityColumns = columnHelper.columns([
  columnHelper.accessor('id', {
    header: 'ID QUERY',
  }),
  columnHelper.accessor('connection', {
    header: 'KONEKSI',
  }),
  columnHelper.accessor('operation', {
    header: 'OPERASI',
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
              : 'border border-neutral-300 text-neutral-700 dark:border-neutral-700 dark:text-neutral-300'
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
  const selectedNodeLabel = useSidebarStore((state) => state.selectedNodeLabel)
  const preference = useThemeStore((state) => state.preference)
  const resolvedTheme = useThemeStore(selectResolvedTheme)

  const [range, setRange] = useState<TimeRange>('today')

  const { data: overview } = useQuery({
    queryKey: ['dashboard-overview', range],
    queryFn: async () => ({
      stats: DASHBOARD_STATS[range],
      connections: SAMPLE_CONNECTIONS,
      activities: SAMPLE_ACTIVITIES,
    }),
    initialData: {
      stats: DASHBOARD_STATS[range],
      connections: SAMPLE_CONNECTIONS,
      activities: SAMPLE_ACTIVITIES,
    },
  })

  const table = useTable({
    features: activityFeatures,
    columns: activityColumns,
    data: overview.activities,
  })

  const themeLabel =
    preference === 'system'
      ? `Device (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`
      : preference === 'dark'
        ? 'Mode Gelap'
        : 'Mode Terang'

  return (
    <AppShell title="Dashboard">
      {/* Welcome & Filter */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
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

        <div className="inline-flex w-fit rounded-lg border border-neutral-200 bg-neutral-200/70 p-1 dark:border-neutral-800 dark:bg-[#171717]">
          {(
            [
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: '30d', label: '30 Hari' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                range === item.id
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#262626] dark:text-white'
                  : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPI Cards */}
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
              {overview.stats.activeConnections}
            </p>
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              4 Engine P0
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Database Sehat
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {overview.stats.healthyDatabases}
            </p>
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              100% Online
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Query Dieksekusi
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <Terminal className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {overview.stats.queriesExecuted}
            </p>
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              +12.4%
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start justify-between">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Rata-rata Latensi
            </p>
            <span className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <p className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
              {overview.stats.avgLatency}
            </p>
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              Localhost
            </span>
          </div>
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
                Adapter P0 siap pakai (MySQL, MariaDB, PostgreSQL, SQLite)
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              <HardDrive className="h-3.5 w-3.5" />
              127.0.0.1
            </span>
          </div>

          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {overview.connections.map((conn) => (
              <div
                key={conn.id}
                className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
                    <Server className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-neutral-950 dark:text-white">
                      {conn.name}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {conn.engine} · {conn.endpoint}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-900 dark:bg-white" />
                  {conn.status}
                </span>
              </div>
            ))}
          </div>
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
                to={ROUTES.LOGIN}
                className="flex w-full items-center justify-between rounded-lg bg-neutral-950 px-3.5 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>Buka Halaman Login</span>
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

      {/* Recent Query Activity Table (TanStack Table v9) */}
      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Aktivitas Query Terbaru
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              4 eksekusi terakhir pada sesi lokal
            </p>
          </div>
        </div>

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
      </section>
    </AppShell>
  )
}
