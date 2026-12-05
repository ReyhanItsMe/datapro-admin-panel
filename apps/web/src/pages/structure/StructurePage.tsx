import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Columns3,
  Database,
  KeyRound,
  Link2,
  ListTree,
  Network,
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

type StructureTab = 'columns' | 'indexes' | 'relations' | 'erd'

const STRUCTURE_TABS = [
  { id: 'columns', label: 'Kolom', icon: Columns3 },
  { id: 'indexes', label: 'Index', icon: ListTree },
  { id: 'relations', label: 'Relasi / FK', icon: Link2 },
  { id: 'erd', label: 'Diagram ERD', icon: Network },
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

  // ERD Schema Diagram cache
  const [erdTables, setErdTables] = useState<TableMetadataDto[]>([])
  const [erdLoading, setErdLoading] = useState(false)

  // Create Table modal
  interface DraftColumnRow {
    id: string
    name: string
    dataType: string
    primaryKey: boolean
    autoIncrement: boolean
    nullable: boolean
  }
  const [createTableOpen, setCreateTableOpen] = useState(false)
  const [newTableName, setNewTableName] = useState('')
  const [draftCols, setDraftCols] = useState<DraftColumnRow[]>([
    {
      id: 'col-1',
      name: 'id',
      dataType: 'INTEGER',
      primaryKey: true,
      autoIncrement: true,
      nullable: false,
    },
    {
      id: 'col-2',
      name: 'name',
      dataType: 'VARCHAR(255)',
      primaryKey: false,
      autoIncrement: false,
      nullable: false,
    },
  ])
  const [creatingTable, setCreatingTable] = useState(false)

  // Add / Drop Foreign Key
  const [fkModalOpen, setFkModalOpen] = useState(false)
  const [fkName, setFkName] = useState('')
  const [fkColumn, setFkColumn] = useState('')
  const [fkRefTable, setFkRefTable] = useState('')
  const [fkRefColumn, setFkRefColumn] = useState('id')
  const [fkOnDelete, setFkOnDelete] = useState('CASCADE')
  const [savingFk, setSavingFk] = useState(false)
  const [dropFkTarget, setDropFkTarget] = useState<string | null>(null)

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

  useEffect(() => {
    if (activeTab !== 'erd' || !activeConnId || tables.length === 0) return
    let cancelled = false
    const targetTables = tables
      .filter((t) => t.type === 'table')
      .slice(0, 15)
    Promise.resolve()
      .then(() => {
        if (!cancelled) setErdLoading(true)
        return Promise.allSettled(
          targetTables.map((t) =>
            explorerService.getTableMetadata(
              activeConnId,
              t.name,
              activeDatabase || undefined,
            ),
          ),
        )
      })
      .then((results) => {
        if (cancelled) return
        const loaded: TableMetadataDto[] = []
        for (const r of results) {
          if (r.status === 'fulfilled') loaded.push(r.value)
        }
        setErdTables(loaded)
        setErdLoading(false)
      })
      .catch(() => {
        if (!cancelled) setErdLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeTab, activeConnId, activeDatabase, tables])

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

  const handleCreateTable = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activeConnId) return
    const cleanTbl = newTableName.trim().replace(/[^a-zA-Z0-9_]/g, '')
    if (!cleanTbl) {
      pushToast({ title: 'Nama tabel tidak valid', variant: 'error' })
      return
    }
    const validCols = draftCols.filter((c) =>
      /^[a-zA-Z0-9_]+$/.test(c.name.trim()),
    )
    if (validCols.length === 0) {
      pushToast({
        title: 'Tambahkan minimal satu kolom yang valid',
        variant: 'error',
      })
      return
    }

    const colLines = validCols.map((c) => {
      const qCol = quoteSqlId(c.name.trim(), activeEngine)
      if (c.autoIncrement && c.primaryKey) {
        if (activeEngine === 'postgresql') {
          return `  ${qCol} SERIAL PRIMARY KEY`
        }
        if (activeEngine === 'mysql' || activeEngine === 'mariadb') {
          return `  ${qCol} INT NOT NULL AUTO_INCREMENT PRIMARY KEY`
        }
        return `  ${qCol} INTEGER PRIMARY KEY AUTOINCREMENT`
      }
      const parts = [`  ${qCol} ${c.dataType}`]
      if (!c.nullable || c.primaryKey) parts.push('NOT NULL')
      if (c.primaryKey) parts.push('PRIMARY KEY')
      return parts.join(' ')
    })

    const sqlStmt = `CREATE TABLE ${quoteSqlId(cleanTbl, activeEngine)} (\n${colLines.join(',\n')}\n);`
    setCreatingTable(true)
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      const refreshed = await explorerService.getTables(
        activeConnId,
        activeDatabase || undefined,
      )
      setTablesState(refreshed)
      setManualTableName(cleanTbl)
      setNewTableName('')
      setCreateTableOpen(false)
      pushToast({ title: `Tabel "${cleanTbl}" dibuat`, variant: 'success' })
    } catch (error) {
      pushToast({
        title: 'Gagal membuat tabel',
        description:
          error instanceof ApiClientError ? error.message : 'Periksa sintaks.',
        variant: 'error',
      })
    } finally {
      setCreatingTable(false)
    }
  }

  const handleAddForeignKey = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()
    if (!activeConnId || !activeTableName) return
    if (activeEngine === 'sqlite') {
      pushToast({
        title: 'SQLite tidak mendukung ALTER TABLE ADD FOREIGN KEY langsung',
        variant: 'error',
      })
      return
    }
    const cleanFk = (
      fkName.trim() || `fk_${activeTableName}_${fkColumn}`
    ).replace(/[^a-zA-Z0-9_]/g, '')
    const cleanCol = fkColumn.trim().replace(/[^a-zA-Z0-9_]/g, '')
    const cleanRefTbl = fkRefTable.trim().replace(/[^a-zA-Z0-9_]/g, '')
    const cleanRefCol = fkRefColumn.trim().replace(/[^a-zA-Z0-9_]/g, '')
    if (!cleanFk || !cleanCol || !cleanRefTbl || !cleanRefCol) {
      pushToast({
        title: 'Lengkapi kolom, tabel referensi, dan kolom referensi',
        variant: 'error',
      })
      return
    }

    const sqlStmt = `ALTER TABLE ${quoteSqlId(activeTableName, activeEngine)} ADD CONSTRAINT ${quoteSqlId(cleanFk, activeEngine)} FOREIGN KEY (${quoteSqlId(cleanCol, activeEngine)}) REFERENCES ${quoteSqlId(cleanRefTbl, activeEngine)} (${quoteSqlId(cleanRefCol, activeEngine)}) ON DELETE ${fkOnDelete};`
    setSavingFk(true)
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      setFkModalOpen(false)
      setFkName('')
      pushToast({ title: `Foreign key "${cleanFk}" ditambahkan`, variant: 'success' })
    } catch (error) {
      pushToast({
        title: 'Gagal menambah Foreign Key',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setSavingFk(false)
    }
  }

  const handleDropForeignKey = async () => {
    if (!activeConnId || !activeTableName || !dropFkTarget) return
    const isMysqlFamily =
      activeEngine === 'mysql' || activeEngine === 'mariadb'
    const sqlStmt = isMysqlFamily
      ? `ALTER TABLE ${quoteSqlId(activeTableName, activeEngine)} DROP FOREIGN KEY ${quoteSqlId(dropFkTarget, activeEngine)};`
      : `ALTER TABLE ${quoteSqlId(activeTableName, activeEngine)} DROP CONSTRAINT ${quoteSqlId(dropFkTarget, activeEngine)};`
    try {
      await queryService.execute(activeConnId, {
        query: sqlStmt,
        database: activeDatabase || undefined,
      })
      await reloadMeta(activeConnId, activeTableName)
      pushToast({ title: `Foreign key "${dropFkTarget}" dihapus`, variant: 'info' })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus Foreign Key',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi ditolak.',
        variant: 'error',
      })
    } finally {
      setDropFkTarget(null)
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
          <section className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between dark:border-neutral-800 dark:bg-[#121212]">
            <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:flex-1">
              <CustomSelect
                value={activeConnId}
                onChange={(val) => {
                  setManualConnId(val)
                  setManualDatabase('')
                  setManualTableName('')
                }}
                options={connOptions}
                className="w-full sm:w-52"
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
                  className="w-full sm:w-44"
                />
              ) : null}
              <CustomSelect
                value={activeTableName}
                onChange={setManualTableName}
                options={tableOptions}
                placeholder="Belum ada tabel"
                className="w-full sm:w-52"
              />
            </div>

            {isSqlEngine ? (
              <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
                <button
                  type="button"
                  onClick={() => setCreateTableOpen(true)}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Buat Tabel
                </button>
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
                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {activeEngine === 'sqlite'
                        ? 'SQLite mendefinisikan Foreign Key saat CREATE TABLE.'
                        : 'Kelola relasi Foreign Key tabel aktif.'}
                    </p>
                    {isSqlEngine && activeEngine !== 'sqlite' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFkColumn(metadata.columns[0]?.name ?? '')
                          setFkRefTable(
                            tables.find((t) => t.name !== activeTableName)
                              ?.name ?? '',
                          )
                          setFkModalOpen(true)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah FK
                      </button>
                    ) : null}
                  </div>
                  {metadata.foreignKeys.length === 0 ? (
                    <div className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                      Tabel ini tidak memiliki Foreign Key.
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                      {metadata.foreignKeys.map((fk) => (
                        <div
                          key={fk.name}
                          className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center"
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
                          <div className="flex items-center gap-2">
                            <span className="w-fit rounded border border-neutral-200 px-2.5 py-1 font-mono text-[11px] text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
                              ON DELETE {fk.onDelete}
                            </span>
                            {isSqlEngine && activeEngine !== 'sqlite' ? (
                              <button
                                type="button"
                                onClick={() => setDropFkTarget(fk.name)}
                                aria-label={`Hapus FK ${fk.name}`}
                                className="rounded p-1.5 text-neutral-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {activeTab === 'erd' ? (
                <div className="p-4">
                  {erdLoading ? (
                    <div className="p-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                      Memuat diagram relasi skema (ERD)...
                    </div>
                  ) : erdTables.length === 0 ? (
                    <div className="p-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                      Tidak ada tabel untuk ditampilkan di diagram ERD.
                    </div>
                  ) : (
                    (() => {
                      const cardW = 248
                      const gapX = 64
                      const rowH = 220
                      const colsPerRow = 3
                      const pad = 20
                      const positions = new Map<
                        string,
                        { x: number; y: number; h: number }
                      >()
                      erdTables.forEach((t, idx) => {
                        const col = idx % colsPerRow
                        const row = Math.floor(idx / colsPerRow)
                        const visibleCols = Math.min(t.columns.length, 6)
                        const h = 44 + visibleCols * 22 + 12
                        positions.set(t.tableName, {
                          x: pad + col * (cardW + gapX),
                          y: pad + row * rowH,
                          h,
                        })
                      })
                      const totalRows = Math.ceil(
                        erdTables.length / colsPerRow,
                      )
                      const canvasW =
                        pad * 2 +
                        Math.min(erdTables.length, colsPerRow) * cardW +
                        Math.max(0, Math.min(erdTables.length, colsPerRow) - 1) *
                          gapX
                      const canvasH = Math.max(260, pad * 2 + totalRows * rowH)

                      const edges: Array<{
                        key: string
                        x1: number
                        y1: number
                        x2: number
                        y2: number
                        label: string
                      }> = []
                      for (const tbl of erdTables) {
                        const fromPos = positions.get(tbl.tableName)
                        if (!fromPos) continue
                        for (const fk of tbl.foreignKeys) {
                          const toPos = positions.get(fk.referencesTable)
                          if (!toPos) continue
                          edges.push({
                            key: `${tbl.tableName}.${fk.column}->${fk.referencesTable}`,
                            x1: fromPos.x + cardW / 2,
                            y1: fromPos.y + fromPos.h / 2,
                            x2: toPos.x + cardW / 2,
                            y2: toPos.y + toPos.h / 2,
                            label: `${fk.column} → ${fk.referencesColumn}`,
                          })
                        }
                      }

                      return (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                            <span>
                              Menampilkan {erdTables.length} tabel ·{' '}
                              {edges.length} relasi FK terdeteksi (klik kartu
                              untuk memilih tabel)
                            </span>
                          </div>
                          <div className="overflow-auto rounded-lg border border-neutral-200 bg-neutral-50/70 dark:border-neutral-800 dark:bg-[#161616]">
                            <div
                              className="relative"
                              style={{
                                width: `${canvasW}px`,
                                height: `${canvasH}px`,
                              }}
                            >
                              <svg
                                width={canvasW}
                                height={canvasH}
                                className="pointer-events-none absolute inset-0"
                              >
                                <defs>
                                  <marker
                                    id="erd-arrow"
                                    markerWidth="8"
                                    markerHeight="8"
                                    refX="6"
                                    refY="4"
                                    orient="auto"
                                  >
                                    <path
                                      d="M0,1 L7,4 L0,7 Z"
                                      className="fill-neutral-500 dark:fill-neutral-400"
                                    />
                                  </marker>
                                </defs>
                                {edges.map((e) => {
                                  const mx = (e.x1 + e.x2) / 2
                                  const d = `M ${e.x1} ${e.y1} C ${mx} ${e.y1}, ${mx} ${e.y2}, ${e.x2} ${e.y2}`
                                  return (
                                    <g key={e.key}>
                                      <path
                                        d={d}
                                        fill="none"
                                        strokeWidth={1.75}
                                        markerEnd="url(#erd-arrow)"
                                        className="stroke-neutral-400 dark:stroke-neutral-500"
                                      />
                                    </g>
                                  )
                                })}
                              </svg>

                              {erdTables.map((tbl) => {
                                const pos = positions.get(tbl.tableName)
                                if (!pos) return null
                                const isSelected =
                                  tbl.tableName === activeTableName
                                return (
                                  <button
                                    key={tbl.tableName}
                                    type="button"
                                    onClick={() => {
                                      setManualTableName(tbl.tableName)
                                      setActiveTab('columns')
                                    }}
                                    style={{
                                      left: `${pos.x}px`,
                                      top: `${pos.y}px`,
                                      width: `${cardW}px`,
                                    }}
                                    className={`absolute overflow-hidden rounded-lg border text-left shadow-sm transition ${
                                      isSelected
                                        ? 'border-neutral-950 bg-white ring-1 ring-neutral-950 dark:border-white dark:bg-[#121212] dark:ring-white'
                                        : 'border-neutral-200 bg-white hover:border-neutral-400 dark:border-neutral-700 dark:bg-[#121212] dark:hover:border-neutral-500'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-100 px-3 py-2 dark:border-neutral-800 dark:bg-[#1a1a1a]">
                                      <span className="truncate font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                                        {tbl.tableName}
                                      </span>
                                      <span className="text-[10px] text-neutral-500">
                                        {tbl.columns.length} col
                                      </span>
                                    </div>
                                    <div className="divide-y divide-neutral-100 px-3 py-1 dark:divide-neutral-800/70">
                                      {tbl.columns.slice(0, 6).map((c) => (
                                        <div
                                          key={c.name}
                                          className="flex items-center justify-between gap-2 py-1 font-mono text-[10px]"
                                        >
                                          <span className="flex items-center gap-1 truncate text-neutral-800 dark:text-neutral-200">
                                            {c.key ? (
                                              <span className="rounded bg-neutral-900 px-1 text-[9px] font-bold text-white dark:bg-white dark:text-neutral-950">
                                                {c.key}
                                              </span>
                                            ) : null}
                                            {c.name}
                                          </span>
                                          <span className="shrink-0 text-neutral-400">
                                            {c.dataType}
                                          </span>
                                        </div>
                                      ))}
                                      {tbl.columns.length > 6 ? (
                                        <div className="py-1 text-[10px] text-neutral-400">
                                          +{tbl.columns.length - 6} kolom
                                          lainnya
                                        </div>
                                      ) : null}
                                    </div>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </div>
                      )
                    })()
                  )}
                </div>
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

      <ConfirmDialog
        open={Boolean(dropFkTarget)}
        onClose={() => setDropFkTarget(null)}
        onConfirm={() => void handleDropForeignKey()}
        title="Hapus Foreign Key?"
        description={
          dropFkTarget
            ? `Constraint "${dropFkTarget}" akan dihapus dari tabel "${activeTableName}".`
            : ''
        }
        confirmLabel="Hapus FK"
        destructive
      />

      <CustomModal
        open={createTableOpen}
        onClose={() => setCreateTableOpen(false)}
        title="Buat Tabel Baru"
        description={`Menjalankan CREATE TABLE pada database ${activeDatabase || 'aktif'}.`}
      >
        <form onSubmit={handleCreateTable} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Tabel
            </label>
            <input
              type="text"
              required
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="misal: invoices"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Daftar Kolom
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraftCols((prev) => [
                    ...prev,
                    {
                      id: `col-${Date.now()}`,
                      name: '',
                      dataType: 'VARCHAR(255)',
                      primaryKey: false,
                      autoIncrement: false,
                      nullable: true,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded border border-neutral-200 px-2 py-1 text-[11px] font-medium dark:border-neutral-800"
              >
                <Plus className="h-3 w-3" />
                Kolom
              </button>
            </div>
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {draftCols.map((col, idx) => (
                <div
                  key={col.id}
                  className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 p-2 dark:border-neutral-800 dark:bg-[#171717]"
                >
                  <input
                    type="text"
                    placeholder="nama_kolom"
                    value={col.name}
                    onChange={(e) =>
                      setDraftCols((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, name: e.target.value } : item,
                        ),
                      )
                    }
                    className="col-span-4 rounded border border-neutral-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-neutral-700 dark:bg-[#121212]"
                  />
                  <select
                    value={col.dataType}
                    onChange={(e) =>
                      setDraftCols((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, dataType: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="col-span-3 rounded border border-neutral-200 bg-white px-1.5 py-1 font-mono text-[11px] dark:border-neutral-700 dark:bg-[#121212]"
                  >
                    {DATA_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <label className="col-span-2 flex items-center gap-1 text-[10px]">
                    <input
                      type="checkbox"
                      checked={col.primaryKey}
                      onChange={(e) =>
                        setDraftCols((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, primaryKey: e.target.checked }
                              : item,
                          ),
                        )
                      }
                    />
                    PK
                  </label>
                  <label className="col-span-2 flex items-center gap-1 text-[10px]">
                    <input
                      type="checkbox"
                      checked={col.autoIncrement}
                      onChange={(e) =>
                        setDraftCols((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, autoIncrement: e.target.checked }
                              : item,
                          ),
                        )
                      }
                    />
                    AI
                  </label>
                  <button
                    type="button"
                    disabled={draftCols.length <= 1}
                    onClick={() =>
                      setDraftCols((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-neutral-400 hover:text-red-500 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setCreateTableOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creatingTable}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {creatingTable ? 'Membuat...' : 'Buat Tabel'}
            </button>
          </div>
        </form>
      </CustomModal>

      <CustomModal
        open={fkModalOpen}
        onClose={() => setFkModalOpen(false)}
        title={`Tambah Foreign Key ke ${activeTableName}`}
        description="Menjalankan ALTER TABLE ADD CONSTRAINT FOREIGN KEY."
      >
        <form onSubmit={handleAddForeignKey} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Constraint (opsional)
            </label>
            <input
              type="text"
              value={fkName}
              onChange={(e) => setFkName(e.target.value)}
              placeholder={`fk_${activeTableName}_${fkColumn || 'ref'}`}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-[#181818]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Kolom Lokal
              </label>
              <input
                type="text"
                required
                value={fkColumn}
                onChange={(e) => setFkColumn(e.target.value)}
                placeholder="user_id"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-[#181818]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                ON DELETE
              </label>
              <select
                value={fkOnDelete}
                onChange={(e) => setFkOnDelete(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-[#181818]"
              >
                <option value="CASCADE">CASCADE</option>
                <option value="SET NULL">SET NULL</option>
                <option value="RESTRICT">RESTRICT</option>
                <option value="NO ACTION">NO ACTION</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Tabel Referensi
              </label>
              <input
                type="text"
                required
                value={fkRefTable}
                onChange={(e) => setFkRefTable(e.target.value)}
                placeholder="users"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-[#181818]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Kolom Referensi
              </label>
              <input
                type="text"
                required
                value={fkRefColumn}
                onChange={(e) => setFkRefColumn(e.target.value)}
                placeholder="id"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-[#181818]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setFkModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingFk}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {savingFk ? 'Menyimpan...' : 'Simpan FK'}
            </button>
          </div>
        </form>
      </CustomModal>
    </AppShell>
  )
}
