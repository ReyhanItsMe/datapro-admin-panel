import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  Database,
  Download,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import { CustomCheckbox } from '../../components/forms/CustomCheckbox'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { backupService, explorerService } from '../../services/dataproService'
import { useToastStore } from '../../stores/toastStore'
import type {
  BackupCapabilitiesDto,
  BackupScheduleDto,
  BackupScheduleInterval,
  BackupSnapshotDto,
  DatabaseTableEntryDto,
} from '../../types/api'

const SCOPE_OPTIONS: SelectOption<'Full Database' | 'Selected Tables'>[] = [
  { value: 'Full Database', label: 'Full Database' },
  { value: 'Selected Tables', label: 'Selected Tables' },
]

const MODE_OPTIONS: SelectOption<'logical' | 'native'>[] = [
  {
    value: 'logical',
    label: 'Logical Snapshot (SQL / JSON)',
    description: 'Portabel di semua engine',
  },
  {
    value: 'native',
    label: 'Engine-Native CLI Dump',
    description: 'mysqldump / pg_dump / mongodump',
  },
]

const INTERVAL_OPTIONS: SelectOption<BackupScheduleInterval>[] = [
  { value: 'hourly', label: 'Setiap 1 Jam' },
  { value: 'every6h', label: 'Setiap 6 Jam' },
  { value: 'daily', label: 'Harian (24 Jam)' },
  { value: 'weekly', label: 'Mingguan (7 Hari)' },
]

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function BackupPage() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const pushToast = useToastStore((state) => state.pushToast)

  const connectedConnections = useMemo(
    () => connections.filter((c) => c.status === 'connected'),
    [connections],
  )

  const [manualConnId, setManualConnId] = useState('')
  const activeConnId = useMemo(() => {
    if (
      manualConnId &&
      connectedConnections.some((c) => c.id === manualConnId)
    ) {
      return manualConnId
    }
    return connectedConnections[0]?.id ?? ''
  }, [manualConnId, connectedConnections])

  const [databases, setDatabases] = useState<string[]>([])
  const [manualDatabase, setManualDatabase] = useState('')
  const activeDatabase = useMemo(() => {
    if (manualDatabase && databases.includes(manualDatabase)) {
      return manualDatabase
    }
    return databases[0] ?? ''
  }, [manualDatabase, databases])

  const [scope, setScope] = useState<'Full Database' | 'Selected Tables'>(
    'Full Database',
  )
  const [backupMode, setBackupMode] = useState<'logical' | 'native'>('logical')
  const [capabilities, setCapabilities] = useState<BackupCapabilitiesDto>({
    mysqldump: false,
    pg_dump: false,
    mongodump: false,
  })
  const [tables, setTables] = useState<DatabaseTableEntryDto[]>([])
  const [selectedTables, setSelectedTables] = useState<string[]>([])

  const [backups, setBackups] = useState<BackupSnapshotDto[]>([])
  const [schedules, setSchedules] = useState<BackupScheduleDto[]>([])
  const [loadingBackups, setLoadingBackups] = useState(false)
  const [creating, setCreating] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<BackupSnapshotDto | null>(
    null,
  )
  const [deleteTarget, setDeleteTarget] = useState<BackupSnapshotDto | null>(
    null,
  )

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
  const [scheduleInterval, setScheduleInterval] =
    useState<BackupScheduleInterval>('daily')
  const [savingSchedule, setSavingSchedule] = useState(false)

  const refreshBackups = async () => {
    setLoadingBackups(true)
    try {
      const [list, schList] = await Promise.all([
        backupService.list(),
        backupService.listSchedules(),
      ])
      setBackups(list)
      setSchedules(schList)
    } catch {
      // ignore error
    } finally {
      setLoadingBackups(false)
    }
  }

  useEffect(() => {
    void loadConnections()
    let cancelled = false
    Promise.all([
      backupService.list(),
      backupService.listSchedules(),
      backupService.capabilities(),
    ])
      .then(([list, schList, caps]) => {
        if (!cancelled) {
          setBackups(list)
          setSchedules(schList)
          setCapabilities(caps)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [loadConnections])

  useEffect(() => {
    if (!activeConnId) return
    let cancelled = false
    explorerService
      .getDatabases(activeConnId)
      .then((dbs) => {
        if (!cancelled) setDatabases(dbs)
      })
      .catch(() => {
        if (!cancelled) setDatabases([])
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId])

  useEffect(() => {
    if (!activeConnId) return
    let cancelled = false
    explorerService
      .getTables(activeConnId, activeDatabase || undefined)
      .then((list) => {
        if (!cancelled) {
          setTables(list.filter((t) => t.type === 'table'))
          setSelectedTables(
            list.filter((t) => t.type === 'table').map((t) => t.name),
          )
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTables([])
          setSelectedTables([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, activeDatabase])

  const connOptions: SelectOption<string>[] = useMemo(
    () =>
      connectedConnections.map((c) => ({
        value: c.id,
        label: c.name,
        description: `${c.engine.toUpperCase()} · ${c.database}`,
        icon: Server,
      })),
    [connectedConnections],
  )

  const dbOptions: SelectOption<string>[] = useMemo(
    () => databases.map((d) => ({ value: d, label: d, icon: Database })),
    [databases],
  )

  const handleCreateBackup = async () => {
    if (!activeConnId) return
    if (scope === 'Selected Tables' && selectedTables.length === 0) {
      pushToast({
        title: 'Pilih minimal satu tabel untuk backup',
        variant: 'error',
      })
      return
    }

    setCreating(true)
    try {
      const created = await backupService.create({
        connectionId: activeConnId,
        database: activeDatabase || undefined,
        scope,
        tables: scope === 'Selected Tables' ? selectedTables : undefined,
        mode: backupMode,
      })
      setBackups((prev) => [created, ...prev])
      pushToast({
        title: 'Backup berhasil dibuat',
        description: `${created.fileName} (${formatBytes(created.sizeBytes)})`,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal membuat backup',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa koneksi database.',
        variant: 'error',
      })
    } finally {
      setCreating(false)
    }
  }

  const handleCreateSchedule = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()
    if (!activeConnId) return
    setSavingSchedule(true)
    try {
      const created = await backupService.createSchedule({
        connectionId: activeConnId,
        database: activeDatabase || undefined,
        scope,
        tables: scope === 'Selected Tables' ? selectedTables : undefined,
        interval: scheduleInterval,
      })
      setSchedules((prev) => [created, ...prev])
      pushToast({
        title: 'Jadwal backup dibuat',
        description: `${created.connectionName} (${created.interval})`,
        variant: 'success',
      })
      setScheduleModalOpen(false)
    } catch (error) {
      pushToast({
        title: 'Gagal membuat jadwal backup',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setSavingSchedule(false)
    }
  }

  const handleToggleSchedule = async (
    schedule: BackupScheduleDto,
    enabled: boolean,
  ) => {
    try {
      const updated = await backupService.toggleSchedule(schedule.id, enabled)
      setSchedules((prev) =>
        prev.map((s) => (s.id === schedule.id ? updated : s)),
      )
      pushToast({
        title: `Jadwal ${enabled ? 'diaktifkan' : 'dinonaktifkan'}`,
        variant: 'info',
      })
    } catch {
      pushToast({ title: 'Gagal mengubah status jadwal', variant: 'error' })
    }
  }

  const handleRunScheduleNow = async (schedule: BackupScheduleDto) => {
    try {
      const snapshot = await backupService.runScheduleNow(schedule.id)
      setBackups((prev) => [snapshot, ...prev])
      const updatedSchedules = await backupService.listSchedules()
      setSchedules(updatedSchedules)
      pushToast({
        title: 'Backup terjadwal dijalankan',
        description: snapshot.fileName,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal menjalankan jadwal',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Pastikan koneksi aktif.',
        variant: 'error',
      })
    }
  }

  const handleDeleteSchedule = async (scheduleId: string) => {
    try {
      await backupService.deleteSchedule(scheduleId)
      setSchedules((prev) => prev.filter((s) => s.id !== scheduleId))
      pushToast({ title: 'Jadwal backup dihapus', variant: 'info' })
    } catch {
      pushToast({ title: 'Gagal menghapus jadwal', variant: 'error' })
    }
  }

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return
    try {
      await backupService.restore(restoreTarget.id)
      pushToast({
        title: 'Restore selesai',
        description: `Data dari "${restoreTarget.fileName}" dipulihkan dan checksum SHA-256 terverifikasi.`,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Restore gagal',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Pastikan koneksi target sedang terhubung.',
        variant: 'error',
      })
    } finally {
      setRestoreTarget(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await backupService.remove(deleteTarget.id)
      setBackups((prev) => prev.filter((b) => b.id !== deleteTarget.id))
      pushToast({ title: 'Arsip backup dihapus', variant: 'info' })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus arsip backup',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <AppShell title="Backup & Restore">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Backup & Restore Database
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Buat snapshot manual atau terjadwal otomatis dengan verifikasi
            SHA-256.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshBackups()}
          disabled={loadingBackups}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loadingBackups ? 'animate-spin' : ''}`}
          />
          Segarkan Arsip
        </button>
      </div>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2.5">
            <Archive className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Buat Backup & Jadwal Otomatis
            </h3>
          </div>

          {connectedConnections.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 p-6 text-center dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Hubungkan minimal satu database di halaman Connections untuk
                membuat backup.
              </p>
              <Link
                to={ROUTES.CONNECTIONS}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-1.5 text-xs font-medium text-white dark:bg-white dark:text-neutral-950"
              >
                Buka Connections
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <CustomSelect
                  label="Koneksi Target"
                  value={activeConnId}
                  onChange={(val) => {
                    setManualConnId(val)
                    setManualDatabase('')
                  }}
                  options={connOptions}
                />
                {databases.length > 1 ? (
                  <CustomSelect
                    label="Database"
                    value={activeDatabase}
                    onChange={setManualDatabase}
                    options={dbOptions}
                  />
                ) : null}
                <CustomSelect
                  label="Cakupan"
                  value={scope}
                  onChange={setScope}
                  options={SCOPE_OPTIONS}
                />
                <CustomSelect
                  label="Mode Dump"
                  value={backupMode}
                  onChange={setBackupMode}
                  options={MODE_OPTIONS}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>CLI Native Host:</span>
                <span className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono dark:border-neutral-800">
                  mysqldump: {capabilities.mysqldump ? 'tersedia' : 'tidak ada'}
                </span>
                <span className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono dark:border-neutral-800">
                  pg_dump: {capabilities.pg_dump ? 'tersedia' : 'tidak ada'}
                </span>
                <span className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono dark:border-neutral-800">
                  mongodump: {capabilities.mongodump ? 'tersedia' : 'tidak ada'}
                </span>
              </div>

              {scope === 'Selected Tables' ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Pilih Tabel / Koleksi ({selectedTables.length} dipilih)
                  </p>
                  <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                    {tables.map((tbl) => (
                      <div
                        key={tbl.name}
                        className="rounded-lg border border-neutral-200 px-3 py-2 dark:border-neutral-800"
                      >
                        <CustomCheckbox
                          checked={selectedTables.includes(tbl.name)}
                          onChange={() =>
                            setSelectedTables((prev) =>
                              prev.includes(tbl.name)
                                ? prev.filter((x) => x !== tbl.name)
                                : [...prev, tbl.name],
                            )
                          }
                          label={tbl.name}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <button
                  type="button"
                  disabled={!activeConnId}
                  onClick={() => setScheduleModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Jadwalkan Otomatis
                </button>
                <button
                  type="button"
                  disabled={creating || !activeConnId}
                  onClick={() => void handleCreateBackup()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Archive className="h-3.5 w-3.5" />
                  {creating ? 'Membuat Snapshot...' : 'Buat Backup Sekarang'}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Ringkasan Penyimpanan
          </h3>
          <dl className="mt-4 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">
                Total Snapshot
              </dt>
              <dd className="font-mono font-semibold text-neutral-950 dark:text-white">
                {backups.length}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">
                Jadwal Aktif
              </dt>
              <dd className="font-mono font-semibold text-neutral-950 dark:text-white">
                {schedules.filter((s) => s.enabled).length} / {schedules.length}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">
                Total Ukuran
              </dt>
              <dd className="font-mono font-semibold text-neutral-950 dark:text-white">
                {formatBytes(
                  backups.reduce((sum, item) => sum + item.sizeBytes, 0),
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500 dark:text-neutral-400">
                Integritas
              </dt>
              <dd className="font-medium text-neutral-950 dark:text-white">
                SHA-256 Verified
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Scheduled Backups Section */}
      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Jadwal Backup Otomatis
            </h3>
          </div>
          {connectedConnections.length > 0 ? (
            <button
              type="button"
              onClick={() => setScheduleModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Plus className="h-3 w-3" />
              Tambah Jadwal
            </button>
          ) : null}
        </div>

        {schedules.length === 0 ? (
          <p className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Belum ada jadwal backup otomatis.
          </p>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-neutral-950 dark:text-white">
                      {sch.connectionName} ({sch.database})
                    </span>
                    <span className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono text-[10px] uppercase dark:border-neutral-800">
                      {sch.interval}
                    </span>
                    <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] dark:border-neutral-800">
                      {sch.scope}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Berikutnya:{' '}
                    {new Date(sch.nextRunAt).toLocaleString('id-ID')}
                    {sch.lastRunAt
                      ? ` · Terakhir: ${new Date(sch.lastRunAt).toLocaleString('id-ID')}`
                      : ' · Belum pernah berjalan'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <CustomSwitch
                    checked={sch.enabled}
                    onChange={(val) => void handleToggleSchedule(sch, val)}
                    label={sch.enabled ? 'Aktif' : 'Nonaktif'}
                  />
                  <button
                    type="button"
                    onClick={() => void handleRunScheduleNow(sch)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <Play className="h-3 w-3" />
                    Jalankan
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSchedule(sch.id)}
                    aria-label={`Hapus jadwal ${sch.connectionName}`}
                    className="rounded p-1.5 text-neutral-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Arsip Backup Tersimpan
          </h3>
        </div>

        {backups.length === 0 ? (
          <p className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Belum ada arsip backup tersimpan.
          </p>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {backups.map((bkp) => (
              <div
                key={bkp.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                      {bkp.fileName}
                    </span>
                    <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] font-medium uppercase dark:border-neutral-800">
                      {bkp.engine}
                    </span>
                    {bkp.verified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-neutral-600 dark:text-neutral-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {bkp.connectionName} ({bkp.database}) · {bkp.tablesCount}{' '}
                    objek · {formatBytes(bkp.sizeBytes)} ·{' '}
                    {new Date(bkp.createdAt).toLocaleString('id-ID')}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a
                    href={backupService.getDownloadUrl(bkp.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh
                  </a>
                  <button
                    type="button"
                    onClick={() => setRestoreTarget(bkp)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(bkp)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <CustomModal
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title="Buat Jadwal Backup Otomatis"
        description="Server akan menjalankan snapshot secara otomatis sesuai interval saat koneksi terhubung."
      >
        <form onSubmit={handleCreateSchedule} className="space-y-4">
          <CustomSelect
            label="Interval Jadwal"
            value={scheduleInterval}
            onChange={setScheduleInterval}
            options={INTERVAL_OPTIONS}
          />
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setScheduleModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingSchedule}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {savingSchedule ? 'Menyimpan...' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => void handleConfirmRestore()}
        title="Restore Database dari Backup?"
        description={
          restoreTarget
            ? `Arsip "${restoreTarget.fileName}" akan dijalankan ke koneksi "${restoreTarget.connectionName}" (${restoreTarget.database}).`
            : ''
        }
        confirmLabel="Jalankan Restore"
        destructive={false}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Hapus Arsip Backup?"
        description={
          deleteTarget
            ? `File "${deleteTarget.fileName}" akan dihapus permanen dari storage.`
            : ''
        }
        confirmLabel="Hapus"
        destructive
      />
    </AppShell>
  )
}
