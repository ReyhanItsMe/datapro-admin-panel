import { useMemo, useState } from 'react'
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {
  Archive,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  Server,
  ShieldCheck,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { AppShell } from '../../layouts/AppShell'
import { useToastStore } from '../../stores/toastStore'

interface BackupArchiveItem {
  id: string
  connectionName: string
  scope: 'Full Database' | 'Selected Tables'
  size: string
  verified: boolean
  createdAt: string
}

const INITIAL_BACKUPS: BackupArchiveItem[] = [
  {
    id: 'BKP-20261204-01',
    connectionName: 'Local PostgreSQL',
    scope: 'Full Database',
    size: '4.8 MB',
    verified: true,
    createdAt: '04 Des 2026 · 10:00',
  },
  {
    id: 'BKP-20261203-02',
    connectionName: 'Local MySQL 8',
    scope: 'Selected Tables',
    size: '1.9 MB',
    verified: true,
    createdAt: '03 Des 2026 · 22:30',
  },
]

const SCOPE_OPTIONS: SelectOption<'Full Database' | 'Selected Tables'>[] = [
  { value: 'Full Database', label: 'Full Database' },
  { value: 'Selected Tables', label: 'Selected Tables' },
]

const SCHEDULE_OPTIONS: SelectOption<string>[] = [
  { value: 'daily', label: 'Harian (02:00 WIB)' },
  { value: 'weekly', label: 'Mingguan (Minggu 02:00)' },
  { value: 'manual', label: 'Manual saja' },
]

const backupTableFeatures = tableFeatures({})
const backupHelper = createColumnHelper<
  typeof backupTableFeatures,
  BackupArchiveItem
>()

export function BackupPage() {
  const connections = useConnectionStore((state) => state.connections)
  const pushToast = useToastStore((state) => state.pushToast)

  const [backups, setBackups] = useState<BackupArchiveItem[]>(INITIAL_BACKUPS)
  const [connId, setConnId] = useState<string>(connections[0]?.id ?? 'conn-pg')
  const [scope, setScope] = useState<'Full Database' | 'Selected Tables'>(
    'Full Database',
  )
  const [autoSchedule, setAutoSchedule] = useState(true)
  const [scheduleFreq, setScheduleFreq] = useState('daily')
  const [restoreTarget, setRestoreTarget] = useState<BackupArchiveItem | null>(
    null,
  )

  const connOptions: SelectOption<string>[] = useMemo(
    () =>
      connections.map((c) => ({
        value: c.id,
        label: c.name,
        description: `${c.engine} · ${c.database}`,
        icon: Server,
      })),
    [connections],
  )

  const handleVerify = (id: string) => {
    setBackups((prev) =>
      prev.map((item) => (item.id === id ? { ...item, verified: true } : item)),
    )
    pushToast({
      title: `Verifikasi checksum ${id} valid`,
      variant: 'success',
    })
  }

  const columns = useMemo(
    () =>
      backupHelper.columns([
        backupHelper.accessor('id', {
          header: 'ID ARSIP',
          cell: (info) => (
            <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
              {info.getValue()}
            </span>
          ),
        }),
        backupHelper.accessor('connectionName', {
          header: 'KONEKSI',
        }),
        backupHelper.accessor('scope', {
          header: 'CAKUPAN',
        }),
        backupHelper.accessor('size', {
          header: 'UKURAN',
        }),
        backupHelper.accessor('createdAt', {
          header: 'WAKTU',
        }),
        backupHelper.display({
          id: 'actions',
          header: 'AKSI',
          cell: ({ row }) => (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleVerify(row.original.id)}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <ShieldCheck className="h-3 w-3" />
                {row.original.verified ? 'Terverifikasi' : 'Verifikasi'}
              </button>
              <button
                type="button"
                onClick={() => setRestoreTarget(row.original)}
                className="inline-flex items-center gap-1 rounded-md bg-neutral-950 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <RotateCcw className="h-3 w-3" />
                Restore
              </button>
            </div>
          ),
        }),
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const table = useTable({
    features: backupTableFeatures,
    columns,
    data: backups,
  })

  const handleCreateBackup = () => {
    const conn = connections.find((c) => c.id === connId) ?? connections[0]
    const nextId = `BKP-${Date.now().toString().slice(-6)}`
    setBackups((prev) => [
      {
        id: nextId,
        connectionName: conn?.name ?? 'Localhost',
        scope,
        size: `${(1.2 + Math.random() * 3.5).toFixed(1)} MB`,
        verified: false,
        createdAt: 'Baru saja',
      },
      ...prev,
    ])
    pushToast({
      title: `Backup ${nextId} selesai dibuat`,
      description: 'Disimpan terisolasi di storage/backups/',
      variant: 'success',
    })
  }

  return (
    <AppShell title="Backup & Restore">
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2.5">
            <Archive className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Buat Backup Baru
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CustomSelect
              label="Koneksi Target"
              value={connId}
              onChange={setConnId}
              options={connOptions}
            />
            <CustomSelect
              label="Cakupan Backup"
              value={scope}
              onChange={setScope}
              options={SCOPE_OPTIONS}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCreateBackup}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Plus className="h-3.5 w-3.5" />
              Mulai Backup
            </button>
          </div>
        </div>

        <div className="space-y-3.5 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Jadwal Backup
            </h3>
          </div>
          <CustomSwitch
            checked={autoSchedule}
            onChange={setAutoSchedule}
            label="Backup Terjadwal"
            description="Aktifkan penjadwalan lokal otomatis."
          />
          <CustomSelect
            label="Frekuensi"
            value={scheduleFreq}
            onChange={setScheduleFreq}
            options={SCHEDULE_OPTIONS}
            disabled={!autoSchedule}
          />
        </div>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Riwayat Backup
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Arsip terisolasi dari konfigurasi aplikasi (PRD Section 16)
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {backups.length} arsip
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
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
                  className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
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

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => {
          if (restoreTarget) {
            pushToast({
              title: `Restore dari ${restoreTarget.id} dijalankan`,
              description: `Target: ${restoreTarget.connectionName}`,
              variant: 'success',
            })
          }
        }}
        title="Konfirmasi Restore Database"
        description={`Restore arsip "${restoreTarget?.id ?? ''}" akan menimpa data pada koneksi ${restoreTarget?.connectionName ?? ''}. Lanjutkan?`}
        confirmLabel="Ya, Restore"
      />
    </AppShell>
  )
}
