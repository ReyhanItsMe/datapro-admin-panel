import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {
  Code2,
  Columns3,
  Copy,
  Database,
  FileJson,
  KeyRound,
  Link2,
  ListTree,
  RefreshCw,
  Search,
  Server,
  Table2,
  TableProperties,
  Terminal,
} from 'lucide-react'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { explorerService } from '../../services/dataproService'
import { useSidebarStore } from '../../stores/sidebarStore'
import type { ActiveEngineKind } from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'
import type {
  ColumnMetaDto,
  DatabaseTableEntryDto,
  IndexMetaDto,
  TableMetadataDto,
} from '../../types/api'
import { quoteSqlId } from '../../utils/sqlIdentifier'

type ExplorerTab = 'columns' | 'indexes' | 'foreignKeys' | 'ddl'

const ENGINE_EXPLORER_TABS = [
  { id: 'sql' as const, label: 'SQL Schema', icon: Table2 },
  { id: 'mongodb' as const, label: 'MongoDB Collections', icon: FileJson },
  { id: 'redis' as const, label: 'Redis Keyspace', icon: KeyRound },
]

const TAB_ITEMS = [
  { id: 'columns', label: 'Kolom', icon: Columns3 },
  { id: 'indexes', label: 'Indexes', icon: ListTree },
  { id: 'foreignKeys', label: 'Relasi / FK', icon: Link2 },
  { id: 'ddl', label: 'SQL DDL', icon: Code2 },
] as const

const colFeatures = tableFeatures({})
const colHelper = createColumnHelper<typeof colFeatures, ColumnMetaDto>()
const columnTableDefs = colHelper.columns([
  colHelper.accessor('name', {
    header: 'KOLOM',
    cell: (info) => {
      const row = info.row.original
      return (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
            {row.name}
          </span>
          {row.key ? (
            <span className="inline-flex items-center gap-0.5 rounded bg-neutral-950 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-neutral-950">
              <KeyRound className="h-2.5 w-2.5" />
              {row.key}
            </span>
          ) : null}
        </div>
      )
    },
  }),
  colHelper.accessor('dataType', {
    header: 'TIPE DATA',
    cell: (info) => (
      <span className="font-mono text-xs text-neutral-700 dark:text-neutral-300">
        {info.getValue()}
      </span>
    ),
  }),
  colHelper.accessor('nullable', {
    header: 'NULLABLE',
    cell: (info) => (
      <span className="rounded border border-neutral-200 px-2 py-0.5 text-[10px] font-medium dark:border-neutral-800">
        {info.getValue() ? 'NULL' : 'NOT NULL'}
      </span>
    ),
  }),
  colHelper.accessor('defaultValue', {
    header: 'DEFAULT',
    cell: (info) => (
      <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
        {info.getValue()}
      </span>
    ),
  }),
  colHelper.accessor('comment', {
    header: 'KETERANGAN',
  }),
])

const idxFeatures = tableFeatures({})
const idxHelper = createColumnHelper<typeof idxFeatures, IndexMetaDto>()
const indexTableDefs = idxHelper.columns([
  idxHelper.accessor('name', {
    header: 'NAMA INDEX',
    cell: (info) => (
      <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
        {info.getValue()}
      </span>
    ),
  }),
  idxHelper.accessor('columns', {
    header: 'KOLOM',
    cell: (info) => (
      <span className="font-mono text-xs text-neutral-700 dark:text-neutral-300">
        ({info.getValue()})
      </span>
    ),
  }),
  idxHelper.accessor('type', {
    header: 'TIPE',
  }),
  idxHelper.accessor('unique', {
    header: 'UNIQUE',
    cell: (info) => (info.getValue() ? 'Ya' : 'Tidak'),
  }),
])

function buildDdlFromMetadata(meta: TableMetadataDto, engine?: string): string {
  const lines = meta.columns.map((col) => {
    const parts = [`  ${quoteSqlId(col.name, engine)} ${col.dataType}`]
    if (!col.nullable) parts.push('NOT NULL')
    if (col.key === 'PK') parts.push('PRIMARY KEY')
    if (col.defaultValue && col.defaultValue !== 'NULL') {
      parts.push(`DEFAULT ${col.defaultValue}`)
    }
    return parts.join(' ')
  })
  return `CREATE TABLE ${quoteSqlId(meta.tableName, engine)} (\n${lines.join(',\n')}\n);`
}

export function ExplorerPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const selectedEngineKind = useSidebarStore(
    (state) => state.selectedEngineKind,
  )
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
  const setDatabaseTables = useSidebarStore((state) => state.setDatabaseTables)

  const [engineOverride, setEngineOverride] = useState<ActiveEngineKind | null>(
    null,
  )
  const activeEngineMode = engineOverride ?? selectedEngineKind

  const connectedConnections = useMemo(
    () =>
      connections.filter((c) => {
        if (c.status !== 'connected') return false
        if (activeEngineMode === 'mongodb') return c.engine === 'mongodb'
        if (activeEngineMode === 'redis') return c.engine === 'redis'
        return c.engine !== 'mongodb' && c.engine !== 'redis'
      }),
    [connections, activeEngineMode],
  )

  const [manualConnId, setManualConnId] = useState<string>('')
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

  const [databasesState, setDatabasesState] = useState<string[]>([])
  const databases = useMemo(() => {
    if (!activeConnId) return []
    const cached = databasesByConnection[activeConnId]
    return cached && cached.length > 0 ? cached : databasesState
  }, [activeConnId, databasesByConnection, databasesState])

  const [manualDatabase, setManualDatabase] = useState<string>('')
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
  const tables = useMemo(
    () => (activeConnId ? tablesState : []),
    [activeConnId, tablesState],
  )
  const [manualTableName, setManualTableName] = useState<string>('')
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
  const metadata =
    activeConnId && activeTableName ? metadataState : null
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<ExplorerTab>('columns')
  const [columnFilter, setColumnFilter] = useState('')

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
      .then((fetchedTables) => {
        if (cancelled) return
        setTablesState(fetchedTables)
        if (activeDatabase) {
          setDatabaseTables(activeConnId, activeDatabase, fetchedTables)
        }
        setErrorMsg(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setErrorMsg(
          error instanceof ApiClientError
            ? error.message
            : 'Gagal memuat daftar tabel dari backend.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, activeDatabase, setDatabaseTables])

  const refreshMetadata = async (connId: string, tableName: string) => {
    if (!connId || !tableName) {
      setMetadataState(null)
      return
    }
    setLoadingMeta(true)
    setErrorMsg(null)
    try {
      const meta = await explorerService.getTableMetadata(
        connId,
        tableName,
        activeDatabase || undefined,
      )
      setMetadataState(meta)
    } catch (error) {
      setMetadataState(null)
      setErrorMsg(
        error instanceof ApiClientError
          ? error.message
          : 'Gagal memuat metadata tabel.',
      )
    } finally {
      setLoadingMeta(false)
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
        if (!cancelled) {
          setMetadataState(meta)
          setErrorMsg(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMetadataState(null)
          setErrorMsg(
            error instanceof ApiClientError
              ? error.message
              : 'Gagal memuat metadata tabel.',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, activeDatabase, activeTableName])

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

  const filteredColumns = useMemo(() => {
    if (!metadata) return []
    const q = columnFilter.trim().toLowerCase()
    if (!q) return metadata.columns
    return metadata.columns.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dataType.toLowerCase().includes(q),
    )
  }, [metadata, columnFilter])

  const columnTable = useTable({
    features: colFeatures,
    columns: columnTableDefs,
    data: filteredColumns,
  })

  const indexTable = useTable({
    features: idxFeatures,
    columns: indexTableDefs,
    data: metadata?.indexes ?? [],
  })

  const activeConnection = connectedConnections.find(
    (c) => c.id === activeConnId,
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
  const ddlText = metadata
    ? buildDdlFromMetadata(metadata, activeConnection?.engine)
    : ''

  return (
    <AppShell title="Database Explorer">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
        <CustomTabs
          layoutId="explorer-engine-tabs"
          items={ENGINE_EXPLORER_TABS}
          activeId={activeEngineMode}
          onChange={setEngineOverride}
        />

        <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
          Inspeksi metadata langsung dari koneksi aktif
        </span>
      </section>

      {connectedConnections.length === 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-10 text-center dark:border-neutral-800 dark:bg-[#121212]">
          <Database className="mx-auto h-8 w-8 text-neutral-400 dark:text-neutral-500" />
          <p className="mt-3 text-sm font-medium text-neutral-950 dark:text-white">
            Belum ada koneksi{' '}
            {activeEngineMode === 'mongodb'
              ? 'MongoDB'
              : activeEngineMode === 'redis'
                ? 'Redis'
                : 'SQL'}{' '}
            yang terhubung
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Buka halaman Connections untuk menambah dan menghubungkan database{' '}
            {activeEngineMode === 'mongodb'
              ? 'MongoDB'
              : activeEngineMode === 'redis'
                ? 'Redis'
                : 'SQLite / MySQL / MariaDB / PostgreSQL'}
            .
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
              {metadata ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="rounded-md border border-neutral-200 px-2 py-1 font-mono text-[11px] dark:border-neutral-800">
                    {activeConnection?.engine.toUpperCase()}
                  </span>
                  <span>
                    {metadata.rowCount.toLocaleString('id-ID')} rows ·{' '}
                    {metadata.sizeLabel}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingMeta || !activeConnId || !activeTableName}
                onClick={() =>
                  void refreshMetadata(activeConnId, activeTableName)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingMeta ? 'animate-spin' : ''}`}
                />
                Segarkan
              </button>
              <Link
                to={ROUTES.DATA_BROWSER}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <TableProperties className="h-3.5 w-3.5" />
                Data Browser
              </Link>
              <Link
                to={ROUTES.QUERY_WORKSPACE}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Terminal className="h-3.5 w-3.5" />
                Query Tabel
              </Link>
            </div>
          </section>

          {errorMsg ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {errorMsg}
            </div>
          ) : tables.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400">
              Database ini belum memiliki tabel. Buat tabel via Query Workspace
              atau pilih file SQLite lain.
            </div>
          ) : metadata ? (
            <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
              <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 p-4 sm:flex-row sm:items-center dark:border-neutral-800">
                <CustomTabs
                  layoutId="explorer-tabs"
                  items={TAB_ITEMS}
                  activeId={activeTab}
                  onChange={setActiveTab}
                />

                {activeTab === 'columns' ? (
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={columnFilter}
                      onChange={(e) => setColumnFilter(e.target.value)}
                      placeholder="Filter kolom..."
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-1.5 pr-3 pl-8 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                    />
                  </div>
                ) : null}
              </div>

              {activeTab === 'columns' ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      {columnTable.getHeaderGroups().map((group) => (
                        <tr
                          key={group.id}
                          className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                        >
                          {group.headers.map((header) => (
                            <th key={header.id} className="px-5 py-3">
                              {header.isPlaceholder ? null : (
                                <columnTable.FlexRender header={header} />
                              )}
                            </th>
                          ))}
                        </tr>
                      ))}
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {columnTable.getRowModel().rows.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                        >
                          {row.getAllCells().map((cell) => (
                            <td
                              key={cell.id}
                              className="px-5 py-3.5 text-xs text-neutral-600 dark:text-neutral-300"
                            >
                              <columnTable.FlexRender cell={cell} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {activeTab === 'indexes' ? (
                metadata.indexes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Tidak ada index tambahan pada tabel ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        {indexTable.getHeaderGroups().map((group) => (
                          <tr
                            key={group.id}
                            className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                          >
                            {group.headers.map((header) => (
                              <th key={header.id} className="px-5 py-3">
                                {header.isPlaceholder ? null : (
                                  <indexTable.FlexRender header={header} />
                                )}
                              </th>
                            ))}
                          </tr>
                        ))}
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {indexTable.getRowModel().rows.map((row) => (
                          <tr
                            key={row.id}
                            className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                          >
                            {row.getAllCells().map((cell) => (
                              <td
                                key={cell.id}
                                className="px-5 py-3.5 text-xs text-neutral-600 dark:text-neutral-300"
                              >
                                <indexTable.FlexRender cell={cell} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : null}

              {activeTab === 'foreignKeys' ? (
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
                            Kolom <span className="font-mono">{fk.column}</span>{' '}
                            →{' '}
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

              {activeTab === 'ddl' ? (
                <div className="p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      DDL untuk {metadata.tableName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(ddlText)
                        pushToast({
                          title: 'DDL disalin ke clipboard',
                          variant: 'info',
                        })
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin DDL
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-xl border border-neutral-200 bg-neutral-50 p-4 font-mono text-xs leading-relaxed text-neutral-800 dark:border-neutral-800 dark:bg-[#171717] dark:text-neutral-200">
                    {ddlText}
                  </pre>
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </AppShell>
  )
}
