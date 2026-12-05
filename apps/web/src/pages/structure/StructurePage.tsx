import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Columns3,
  Database,
  KeyRound,
  Link2,
  ListTree,
  Pencil,
  Plus,
  Server,
  Table2,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { explorerService, queryService } from '../../services/dataproService'
import { useSidebarStore } from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'
import type { DatabaseTableEntryDto, TableMetadataDto } from '../../types/api'
import { quoteSqlId } from '../../utils/sqlIdentifier'

type StructureTab = 'columns' | 'indexes' | 'relations'

const STRUCTURE_TABS = [
  { id: 'columns', label: 'Kolom', icon: Columns3 },
  { id: 'indexes', label: 'Index', icon: ListTree },
  { id: 'relations', label: 'Relasi / FK', icon: Link2 },
] as const

const DATA_TYPE_OPTIONS: SelectOption<string>[] = [
  { value: 'VARCHAR(255)', label: 'VARCHAR(255)' },
  { value: 'TEXT', label: 'TEXT' },
  { value: 'INTEGER', label: 'INTEGER' },
  { value: 'REAL', label: 'REAL' },
  { value: 'BLOB', label: 'BLOB' },
  { value: 'NUMERIC', label: 'NUMERIC' },
]

export function StructurePage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const selectedConnectionId = useSidebarStore(
    (state) => state.selectedConnectionId,
  )
  const selectedDatabaseName = useSidebarStore(
    (state) => state.selectedDatabaseName,
  )
  const selectedTableName = useSidebarStore((state) => state.selectedTableName)
  const databasesByConnection = useSidebarStore(
    (state) => state.databasesByConnection,
  )
  const tablesByDatabase = useSidebarStore((state) => state.tablesByDatabase)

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
    if (
      selectedConnectionId &&
      connectedConnections.some((c) => c.id === selectedConnectionId)
    ) {
      return selectedConnectionId
    }
    return connectedConnections[0]?.id ?? ''
  }, [manualConnId, selectedConnectionId, connectedConnections])

  const activeEngine = connectedConnections.find(
    (c) => c.id === activeConnId,
  )?.engine

  const [databasesState, setDatabasesState] = useState<string[]>([])
  const databases = useMemo(() => {
    if (!activeConnId) return []
    const cached = databasesByConnection[activeConnId]
    return cached && cached.length > 0 ? cached : databasesState
  }, [activeConnId, databasesByConnection, databasesState])

  const [manualDatabase, setManualDatabase] = useState('')
  const activeDatabase = useMemo(() => {
    if (manualDatabase && databases.includes(manualDatabase)) {
      return manualDatabase
    }
    if (selectedDatabaseName && databases.includes(selectedDatabaseName)) {
      return selectedDatabaseName
    }
    return databases[0] ?? ''
  }, [manualDatabase, selectedDatabaseName, databases])

  const [tablesState, setTablesState] = useState<DatabaseTableEntryDto[]>([])
  const tables = useMemo(() => {
    if (!activeConnId) return []
    if (activeDatabase) {
      return tablesByDatabase[`${activeConnId}::${activeDatabase}`] ?? tablesState
    }
    return tablesState
  }, [activeConnId, activeDatabase, tablesByDatabase, tablesState])
  const [manualTableName, setManualTableName] = useState('')
  const activeTableName = useMemo(() => {
    if (manualTableName && tables.some((t) => t.name === manualTableName)) {
      return manualTableName
    }
    if (selectedTableName && tables.some((t) => t.name === selectedTableName)) {
      return selectedTableName
    }
    return tables[0]?.name ?? ''
  }, [manualTableName, selectedTableName, tables])

  const [metadataState, setMetadataState] = useState<TableMetadataDto | null>(
    null,
  )
  const metadata = activeConnId && activeTableName ? metadataState : null
  const [activeTab, setActiveTab] = useState<StructureTab>('columns')

  // Add Column modal
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [newColType, setNewColType] = useState('VARCHAR(255)')
  const [newColNullable, setNewColNullable] = useState(true)
  const [newColDefault, setNewColDefault] = useState('')
  const [savingCol, setSavingCol] = useState(false)

  // Rename Column modal
  const [renameTarget, setRenameTarget] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renamingCol, setRenamingCol] = useState(false)

  // Drop Column confirm
  const [dropColTarget, setDropColTarget] = useState<string | null>(null)

  // Create Index modal
  const [indexModalOpen, setIndexModalOpen] = useState(false)
  const [newIndexName, setNewIndexName] = useState('')
  const [newIndexCols, setNewIndexCols] = useState('')
  const [newIndexUnique, setNewIndexUnique] = useState(false)
  const [savingIndex, setSavingIndex] = useState(false)

  // Drop Index & Drop Table confirms
  const [dropIndexTarget, setDropIndexTarget] = useState<string | null>(null)
  const [dropTableConfirm, setDropTableConfirm] = useState(false)

  useEffect(() => {
    void loadConnections()
  }, [loadConnections])

  useEffect(() => {
    if (!activeConnId) return
    let cancelled = false
    explorerService
      .getDatabases(activeConnId)
      .then((dbs) => {
        if (!cancelled) setDatabasesState(dbs)
      })
      .catch(() => undefined)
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
        if (!cancelled) setTablesState(list)
      })
      .catch(() => {
        if (!cancelled) setTablesState([])
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, activeDatabase])

  const reloadMeta = async (connId: string, tableName: string) => {
    if (!connId || !tableName) {
      setMetadataState(null)
      return
    }
    try {
      const meta = await explorerService.getTableMetadata(
        connId,
        tableName,
        activeDatabase || undefined,
      )
      setMetadataState(meta)
    } catch {
      setMetadataState(null)
    }
  }

  useEffect(() => {
    if (!activeConnId || !activeTableName) return
    let cancelled = false
    explorerService
      .getTableMetadata(
        activeConnId,
        activeTableName,
        activeDatabase || undefined,
      )
      .then((meta) => {
        if (!cancelled) setMetadataState(meta)
      })
      .catch(() => {
        if (!cancelled) setMetadataState(null)
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, activeTableName, activeDatabase])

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

  const tableOptions: SelectOption<string>[] = useMemo(
    () =>
      tables.map((t) => ({
        value: t.name,
        label: t.name,
        description: t.type,
        icon: Table2,
      })),
    [tables],
  )

  const dbOptions: SelectOption<string>[] = useMemo(
    () =>
      databases.map((db) => ({
        value: db,
        label: db,
        icon: Database,
      })),
    [databases],
  )

  const handleAddColumn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activeConnId || !activeTableName) return

    const cleanName = newColName.trim().replace(/[^a-zA-Z0-9_]/g, '')
    if (!cleanName) {
      pushToast({ title: 'Nama kolom tidak valid', variant: 'error' })
      return
    }

    const isMysqlFamily =
      activeEngine === 'mysql' || activeEngine === 'mariadb'
    const canHaveDefault =
      !isMysqlFamily || (newColType !== 'TEXT' && newColType !== 'BLOB')

    const defaultPart = newColDefault.trim()
      ? ` DEFAULT '${newColDefault.trim().replace(/'/g, "''")}'`
      : newColNullable || !canHaveDefault
        ? ''
        : " DEFAULT ''"
    const nullPart = newColNullable ? '' : ' NOT NULL'
    const sqlStmt = `ALTER TABLE ${quoteSqlId(activeTableName, activeEngine)} ADD COLUMN ${quoteSqlId(cleanName, activeEngine)} ${newColType}${nullPart}${defaultPart};`

    setSavingCol(true)
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      pushToast({
        title: `Kolom "${cleanName}" ditambahkan`,
        description: sqlStmt,
        variant: 'success',
      })
      setNewColName('')
      setNewColDefault('')
      setAddModalOpen(false)
    } catch (error) {
      pushToast({
        title: 'Gagal menambah kolom',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa tipe dan nilai default kolom.',
        variant: 'error',
      })
    } finally {
      setSavingCol(false)
    }
  }

  const handleRenameColumn = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()
    if (!activeConnId || !activeTableName || !renameTarget) return
    const cleanNew = renameValue.trim().replace(/[^a-zA-Z0-9_]/g, '')
    if (!cleanNew) {
      pushToast({ title: 'Nama kolom baru tidak valid', variant: 'error' })
      return
    }

    const sqlStmt = `ALTER TABLE ${quoteSqlId(activeTableName, activeEngine)} RENAME COLUMN ${quoteSqlId(renameTarget, activeEngine)} TO ${quoteSqlId(cleanNew, activeEngine)};`
    setRenamingCol(true)
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      pushToast({
        title: `Kolom "${renameTarget}" diubah ke "${cleanNew}"`,
        variant: 'success',
      })
      setRenameTarget(null)
    } catch (error) {
      pushToast({
        title: 'Gagal mengubah nama kolom',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setRenamingCol(false)
    }
  }

  const handleDropColumn = async () => {
    if (!activeConnId || !activeTableName || !dropColTarget) return
    const sqlStmt = `ALTER TABLE ${quoteSqlId(activeTableName, activeEngine)} DROP COLUMN ${quoteSqlId(dropColTarget, activeEngine)};`
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      pushToast({
        title: `Kolom "${dropColTarget}" dihapus`,
        variant: 'info',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus kolom',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi ditolak.',
        variant: 'error',
      })
    } finally {
      setDropColTarget(null)
    }
  }

  const handleCreateIndex = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activeConnId || !activeTableName) return
    const cleanIdx = newIndexName.trim().replace(/[^a-zA-Z0-9_]/g, '')
    const cols = newIndexCols
      .split(',')
      .map((c) => c.trim().replace(/[^a-zA-Z0-9_]/g, ''))
      .filter(Boolean)
    if (!cleanIdx || cols.length === 0) {
      pushToast({
        title: 'Nama index dan minimal satu kolom wajib diisi',
        variant: 'error',
      })
      return
    }

    const colList = cols.map((c) => quoteSqlId(c, activeEngine)).join(', ')
    const uniqueKw = newIndexUnique ? 'UNIQUE ' : ''
    const sqlStmt = `CREATE ${uniqueKw}INDEX ${quoteSqlId(cleanIdx, activeEngine)} ON ${quoteSqlId(activeTableName, activeEngine)} (${colList});`

    setSavingIndex(true)
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      pushToast({ title: `Index "${cleanIdx}" dibuat`, variant: 'success' })
      setNewIndexName('')
      setNewIndexCols('')
      setIndexModalOpen(false)
    } catch (error) {
      pushToast({
        title: 'Gagal membuat index',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setSavingIndex(false)
    }
  }

  const handleDropIndex = async () => {
    if (!activeConnId || !activeTableName || !dropIndexTarget) return
    const isMysqlFamily =
      activeEngine === 'mysql' || activeEngine === 'mariadb'
    const sqlStmt = isMysqlFamily
      ? `DROP INDEX ${quoteSqlId(dropIndexTarget, activeEngine)} ON ${quoteSqlId(activeTableName, activeEngine)};`
      : `DROP INDEX ${quoteSqlId(dropIndexTarget, activeEngine)};`
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      pushToast({
        title: `Index "${dropIndexTarget}" dihapus`,
        variant: 'info',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus index',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setDropIndexTarget(null)
    }
  }

  const handleDropTable = async () => {
    if (!activeConnId || !activeTableName) return
    const sqlStmt = `DROP TABLE ${quoteSqlId(activeTableName, activeEngine)};`
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      pushToast({
        title: `Tabel "${activeTableName}" dihapus`,
        variant: 'info',
      })
      const refreshed = await explorerService.getTables(
        activeConnId,
        activeDatabase || undefined,
      )
      setTablesState(refreshed)
      setManualTableName('')
      setMetadataState(null)
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus tabel',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi ditolak.',
        variant: 'error',
      })
    } finally {
      setDropTableConfirm(false)
    }
  }

  const isSqlEngine =
    activeEngine !== 'mongodb' && activeEngine !== 'redis'

  return (
    <AppShell title="Structure & Schema">
      {connectedConnections.length === 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-10 text-center dark:border-neutral-800 dark:bg-[#121212]">
          <Database className="mx-auto h-8 w-8 text-neutral-400 dark:text-neutral-500" />
          <p className="mt-3 text-sm font-medium text-neutral-950 dark:text-white">
            Belum ada koneksi database yang terhubung
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Hubungkan database di halaman Connections untuk mengelola struktur
            tabel & index.
          </p>
          <Link
            to={ROUTES.CONNECTIONS}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Buka Connections
          </Link>
        </section>
      ) : (
        <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              <CustomSelect
                value={activeConnId}
                onChange={(val) => {
                  setManualConnId(val)
                  setManualDatabase('')
                  setManualTableName('')
                }}
                options={connOptions}
                className="w-full min-w-[160px] sm:w-52"
              />
              {databases.length > 1 ? (
                <CustomSelect
                  value={activeDatabase}
                  onChange={(val) => {
                    setManualDatabase(val)
                    setManualTableName('')
                  }}
                  options={dbOptions}
                  placeholder="Pilih database"
                  className="w-full min-w-[150px] sm:w-44"
                />
              ) : null}
              <CustomSelect
                value={activeTableName}
                onChange={setManualTableName}
                options={tableOptions}
                placeholder="Belum ada tabel"
                className="w-full min-w-[160px] sm:w-52"
              />
            </div>

            {isSqlEngine ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!activeTableName}
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Kolom
                </button>
                <button
                  type="button"
                  disabled={!activeTableName}
                  onClick={() => setIndexModalOpen(true)}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <ListTree className="h-3.5 w-3.5" />
                  Buat Index
                </button>
                <button
                  type="button"
                  disabled={!activeTableName}
                  onClick={() => setDropTableConfirm(true)}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Tabel
                </button>
              </div>
            ) : null}
          </section>

          {tables.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400">
              Database ini belum memiliki tabel.
            </div>
          ) : metadata ? (
            <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
              <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 p-4 sm:flex-row sm:items-center dark:border-neutral-800">
                <CustomTabs
                  layoutId="structure-tabs"
                  items={STRUCTURE_TABS}
                  activeId={activeTab}
                  onChange={setActiveTab}
                />
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  {metadata.columns.length} kolom · {metadata.indexes.length}{' '}
                  index · {metadata.foreignKeys.length} relasi
                </span>
              </div>

              {activeTab === 'columns' ? (
                <div className="space-y-2.5 p-4">
                  {metadata.columns.map((col) => (
                    <div
                      key={col.name}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#171717]"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                          {col.name}
                        </span>
                        <span className="rounded border border-neutral-200 bg-white px-2 py-0.5 font-mono text-[10px] text-neutral-700 dark:border-neutral-700 dark:bg-[#121212] dark:text-neutral-300">
                          {col.dataType}
                        </span>
                        {col.key ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-neutral-950 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                            <KeyRound className="h-2.5 w-2.5" />
                            {col.key}
                          </span>
                        ) : null}
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {col.nullable ? 'NULL' : 'NOT NULL'} · Default:{' '}
                          {col.defaultValue}
                        </span>
                      </div>

                      {isSqlEngine ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRenameTarget(col.name)
                              setRenameValue(col.name)
                            }}
                            aria-label={`Ubah nama kolom ${col.name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            <Pencil className="h-3 w-3" />
                            Ubah Nama
                          </button>
                          {col.key !== 'PK' ? (
                            <button
                              type="button"
                              onClick={() => setDropColTarget(col.name)}
                              aria-label={`Hapus kolom ${col.name}`}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3 w-3" />
                              Hapus
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {activeTab === 'indexes' ? (
                metadata.indexes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Tidak ada index tambahan pada tabel ini.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {metadata.indexes.map((idx) => (
                      <div
                        key={idx.name}
                        className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                            {idx.name}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-neutral-500 dark:text-neutral-400">
                            Kolom: ({idx.columns}) · {idx.type}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-fit rounded border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                            {idx.unique ? 'UNIQUE' : 'NON-UNIQUE'}
                          </span>
                          {isSqlEngine && idx.name !== 'PRIMARY' ? (
                            <button
                              type="button"
                              onClick={() => setDropIndexTarget(idx.name)}
                              aria-label={`Hapus index ${idx.name}`}
                              className="rounded p-1.5 text-neutral-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {activeTab === 'relations' ? (
                metadata.foreignKeys.length === 0 ? (
                  <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Tabel ini tidak memiliki Foreign Key.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {metadata.foreignKeys.map((fk) => (
                      <div
                        key={fk.name}
                        className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                            {fk.name}
                          </p>
                          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="font-mono">{fk.column}</span> →{' '}
                            <span className="font-mono">
                              {fk.referencesTable}.{fk.referencesColumn}
                            </span>
                          </p>
                        </div>
                        <span className="w-fit rounded border border-neutral-200 px-2.5 py-1 font-mono text-[11px] text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
                          ON DELETE {fk.onDelete}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </section>
          ) : null}
        </>
      )}

      <CustomModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={`Tambah Kolom ke ${activeTableName}`}
        description="Menjalankan ALTER TABLE ADD COLUMN langsung ke database aktif."
      >
        <form onSubmit={handleAddColumn} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Kolom
            </label>
            <input
              type="text"
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="misal: phone_number"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <CustomSelect
            label="Tipe Data"
            value={newColType}
            onChange={setNewColType}
            options={DATA_TYPE_OPTIONS}
          />

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Default Value (opsional)
            </label>
            <input
              type="text"
              value={newColDefault}
              onChange={(e) => setNewColDefault(e.target.value)}
              placeholder="kosongkan jika tidak ada"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <CustomSwitch
            checked={newColNullable}
            onChange={setNewColNullable}
            label="Izinkan NULL"
          />

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingCol}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {savingCol ? 'Menyimpan...' : 'Tambah Kolom'}
            </button>
          </div>
        </form>
      </CustomModal>

      <CustomModal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title={`Ubah Nama Kolom "${renameTarget ?? ''}"`}
        description="Menjalankan ALTER TABLE RENAME COLUMN."
      >
        <form onSubmit={handleRenameColumn} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Kolom Baru
            </label>
            <input
              type="text"
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={renamingCol}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {renamingCol ? 'Menyimpan...' : 'Simpan Nama'}
            </button>
          </div>
        </form>
      </CustomModal>

      <CustomModal
        open={indexModalOpen}
        onClose={() => setIndexModalOpen(false)}
        title={`Buat Index pada ${activeTableName}`}
        description="Menjalankan CREATE [UNIQUE] INDEX langsung."
      >
        <form onSubmit={handleCreateIndex} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Index
            </label>
            <input
              type="text"
              required
              value={newIndexName}
              onChange={(e) => setNewIndexName(e.target.value)}
              placeholder={`idx_${activeTableName}_col`}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Kolom (pisahkan dengan koma)
            </label>
            <input
              type="text"
              required
              value={newIndexCols}
              onChange={(e) => setNewIndexCols(e.target.value)}
              placeholder="email, created_at"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>
          <CustomSwitch
            checked={newIndexUnique}
            onChange={setNewIndexUnique}
            label="UNIQUE Index"
          />
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setIndexModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingIndex}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {savingIndex ? 'Membuat...' : 'Buat Index'}
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(dropColTarget)}
        onClose={() => setDropColTarget(null)}
        onConfirm={() => void handleDropColumn()}
        title="Hapus Kolom Permanen?"
        description={
          dropColTarget
            ? `Menjalankan ALTER TABLE ${activeTableName} DROP COLUMN ${dropColTarget}. Semua data pada kolom ini akan hilang.`
            : ''
        }
        confirmLabel="Hapus Kolom"
        destructive
      />

      <ConfirmDialog
        open={Boolean(dropIndexTarget)}
        onClose={() => setDropIndexTarget(null)}
        onConfirm={() => void handleDropIndex()}
        title="Hapus Index?"
        description={
          dropIndexTarget
            ? `Index "${dropIndexTarget}" akan dihapus dari tabel "${activeTableName}".`
            : ''
        }
        confirmLabel="Hapus Index"
        destructive
      />

      <ConfirmDialog
        open={dropTableConfirm}
        onClose={() => setDropTableConfirm(false)}
        onConfirm={() => void handleDropTable()}
        title={`Hapus Tabel "${activeTableName}"?`}
        description="Perintah DROP TABLE akan menghapus tabel beserta seluruh isinya secara permanen."
        confirmLabel="Hapus Tabel"
        destructive
      />
    </AppShell>
  )
}
