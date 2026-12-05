import { useMemo, useState } from 'react'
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
  Search,
  Table2,
  TableProperties,
  Terminal,
} from 'lucide-react'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import {
  MOCK_TABLE_SCHEMAS,
  type ColumnMeta,
  type IndexMeta,
} from '../../features/database-explorer/mockMetadata'
import {
  INITIAL_MONGO_DOCUMENTS,
  INITIAL_REDIS_KEYS,
  MOCK_MONGO_COLLECTIONS,
} from '../../features/document-viewer/mockNoSqlData'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import {
  useSidebarStore,
  type ActiveEngineKind,
} from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'

type ExplorerTab = 'columns' | 'indexes' | 'foreignKeys' | 'ddl'

const TABLE_SELECT_OPTIONS: SelectOption<string>[] = MOCK_TABLE_SCHEMAS.map(
  (item) => ({
    value: item.id,
    label: `${item.database}.${item.tableName}`,
    description: `${item.connection} · ${item.rowCount.toLocaleString('id-ID')} rows`,
    icon: Table2,
  }),
)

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
const colHelper = createColumnHelper<typeof colFeatures, ColumnMeta>()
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
const idxHelper = createColumnHelper<typeof idxFeatures, IndexMeta>()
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
      <span className="font-mono text-xs">{info.getValue()}</span>
    ),
  }),
  idxHelper.accessor('type', {
    header: 'TIPE',
  }),
  idxHelper.accessor('unique', {
    header: 'UNIQUE',
    cell: (info) => (
      <span className="rounded border border-neutral-200 px-2 py-0.5 text-[10px] font-medium dark:border-neutral-800">
        {info.getValue() ? 'Ya' : 'Tidak'}
      </span>
    ),
  }),
])

export function ExplorerPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const selectedEngineKind = useSidebarStore(
    (state) => state.selectedEngineKind,
  )
  const selectedNodeId = useSidebarStore((state) => state.selectedNodeId)
  const selectedNodeLabel = useSidebarStore((state) => state.selectedNodeLabel)
  const selectDatabaseNode = useSidebarStore(
    (state) => state.selectDatabaseNode,
  )
  const [selectedTableId, setSelectedTableId] = useState<string>('users')
  const [activeTab, setActiveTab] = useState<ExplorerTab>('columns')
  const [columnSearch, setColumnSearch] = useState('')

  const activeSchema = useMemo(
    () =>
      MOCK_TABLE_SCHEMAS.find((item) => item.id === selectedTableId) ??
      MOCK_TABLE_SCHEMAS[0],
    [selectedTableId],
  )

  const filteredColumns = useMemo(() => {
    const q = columnSearch.trim().toLowerCase()
    if (!q) return activeSchema.columns
    return activeSchema.columns.filter(
      (col) =>
        col.name.toLowerCase().includes(q) ||
        col.dataType.toLowerCase().includes(q),
    )
  }, [activeSchema.columns, columnSearch])

  const columnsTable = useTable({
    features: colFeatures,
    columns: columnTableDefs,
    data: filteredColumns,
  })

  const indexesTable = useTable({
    features: idxFeatures,
    columns: indexTableDefs,
    data: activeSchema.indexes,
  })

  const ddlSnippet = useMemo(() => {
    const lines = activeSchema.columns.map((col) => {
      const nullablePart = col.nullable ? '' : ' NOT NULL'
      const defaultPart =
        col.defaultValue !== '-' ? ` DEFAULT ${col.defaultValue}` : ''
      const pkPart = col.key === 'PK' ? ' PRIMARY KEY' : ''
      return `  ${col.name} ${col.dataType}${nullablePart}${defaultPart}${pkPart}`
    })
    return `CREATE TABLE ${activeSchema.database}.${activeSchema.tableName} (\n${lines.join(',\n')}\n);`
  }, [activeSchema])

  const handleCopyDdl = async () => {
    try {
      await navigator.clipboard.writeText(ddlSnippet)
      pushToast({
        title: 'SQL DDL disalin ke clipboard',
        variant: 'success',
      })
    } catch {
      pushToast({
        title: 'Gagal menyalin DDL',
        variant: 'error',
      })
    }
  }

  const handleEngineSwitch = (nextEngine: ActiveEngineKind) => {
    selectDatabaseNode(selectedNodeId, selectedNodeLabel, nextEngine)
  }

  return (
    <AppShell title="Database Explorer">
      {/* Engine Switcher */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <CustomTabs
          layoutId="explorer-engine-tabs"
          items={ENGINE_EXPLORER_TABS}
          activeId={selectedEngineKind}
          onChange={handleEngineSwitch}
        />
        <span className="truncate font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
          Objek: {selectedNodeLabel}
        </span>
      </div>

      {selectedEngineKind === 'mongodb' ? (
        <section className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {MOCK_MONGO_COLLECTIONS.map((col) => {
              const docCount = INITIAL_MONGO_DOCUMENTS.filter(
                (d) => d.collectionId === col.id,
              ).length
              return (
                <div
                  key={col.id}
                  className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileJson className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
                        <h3 className="font-mono text-sm font-semibold text-neutral-950 dark:text-white">
                          {col.database}.{col.name}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        {docCount} sample dokumen · Avg size: {col.avgObjSize}
                      </p>
                    </div>
                    <Link
                      to={ROUTES.DATA_BROWSER}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                    >
                      <TableProperties className="h-3.5 w-3.5" />
                      Buka Dokumen
                    </Link>
                  </div>

                  <div className="mt-4 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                    <p className="mb-2 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase dark:text-neutral-500">
                      Indexes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {col.indexes.map((idx) => (
                        <span
                          key={idx}
                          className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[11px] text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300"
                        >
                          {idx}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ) : selectedEngineKind === 'redis' ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Redis Keyspace Metadata (db0)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Local Redis Cache (127.0.0.1:6379) · {INITIAL_REDIS_KEYS.length}{' '}
                key terdeteksi
              </p>
            </div>
            <Link
              to={ROUTES.DATA_BROWSER}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Buka Redis Key Browser
            </Link>
          </div>

          <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {INITIAL_REDIS_KEYS.map((entry) => (
              <div
                key={entry.key}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded bg-neutral-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                    {entry.type}
                  </span>
                  <span className="font-mono font-medium text-neutral-900 dark:text-white">
                    {entry.key}
                  </span>
                </div>
                <div className="flex items-center gap-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span>{entry.sizeBytes} B</span>
                  <span>
                    {entry.ttlSeconds === -1
                      ? 'Persistent'
                      : `TTL ${entry.ttlSeconds}s`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <>
          {/* Top Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <CustomSelect
            value={selectedTableId}
            onChange={setSelectedTableId}
            options={TABLE_SELECT_OPTIONS}
            className="w-full sm:w-72"
          />
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            <span className="font-medium text-neutral-800 dark:text-neutral-200">
              {activeSchema.connection}
            </span>{' '}
            · {activeSchema.engine}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={ROUTES.DATA_BROWSER}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <TableProperties className="h-3.5 w-3.5" />
            Lihat Data
          </Link>
          <Link
            to={ROUTES.QUERY_WORKSPACE}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Terminal className="h-3.5 w-3.5" />
            Query Tabel
          </Link>
        </div>
      </div>

      {/* Metadata Overview Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Jumlah Kolom
          </p>
          <p className="mt-1.5 text-xl font-semibold text-neutral-950 dark:text-white">
            {activeSchema.columns.length}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Estimasi Baris
          </p>
          <p className="mt-1.5 text-xl font-semibold text-neutral-950 dark:text-white">
            {activeSchema.rowCount.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Ukuran Tabel
          </p>
          <p className="mt-1.5 text-xl font-semibold text-neutral-950 dark:text-white">
            {activeSchema.sizeLabel}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Collation
          </p>
          <p className="mt-1.5 truncate font-mono text-sm font-semibold text-neutral-950 dark:text-white">
            {activeSchema.collation}
          </p>
        </div>
      </section>

      {/* Tabs + Detail Panel */}
      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 p-4 sm:flex-row sm:items-center dark:border-neutral-800">
          <CustomTabs
            layoutId="explorer-detail-tabs"
            items={TAB_ITEMS}
            activeId={activeTab}
            onChange={setActiveTab}
          />

          {activeTab === 'columns' ? (
            <div className="relative sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={columnSearch}
                onChange={(e) => setColumnSearch(e.target.value)}
                placeholder="Filter kolom..."
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-1.5 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
              />
            </div>
          ) : null}
        </div>

        {activeTab === 'columns' ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                {columnsTable.getHeaderGroups().map((group) => (
                  <tr
                    key={group.id}
                    className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                  >
                    {group.headers.map((header) => (
                      <th key={header.id} className="px-5 py-3">
                        {header.isPlaceholder ? null : (
                          <columnsTable.FlexRender header={header} />
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {columnsTable.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-5 py-3.5 text-xs text-neutral-700 dark:text-neutral-300"
                      >
                        <columnsTable.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {activeTab === 'indexes' ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                {indexesTable.getHeaderGroups().map((group) => (
                  <tr
                    key={group.id}
                    className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                  >
                    {group.headers.map((header) => (
                      <th key={header.id} className="px-5 py-3">
                        {header.isPlaceholder ? null : (
                          <indexesTable.FlexRender header={header} />
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {indexesTable.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-5 py-3.5 text-xs text-neutral-700 dark:text-neutral-300"
                      >
                        <indexesTable.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {activeTab === 'foreignKeys' ? (
          <div className="p-5">
            {activeSchema.foreignKeys.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-200 py-10 text-center dark:border-neutral-800">
                <Database className="h-5 w-5 text-neutral-400" />
                <p className="mt-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Tabel ini tidak memiliki Foreign Key.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeSchema.foreignKeys.map((fk) => (
                  <div
                    key={fk.name}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#171717]"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                        {fk.name}
                      </p>
                      <p className="mt-1 font-mono text-xs text-neutral-500 dark:text-neutral-400">
                        {activeSchema.tableName}.{fk.column} →{' '}
                        {fk.referencesTable}.{fk.referencesColumn}
                      </p>
                    </div>
                    <span className="w-fit rounded border border-neutral-200 bg-white px-2.5 py-1 font-mono text-[11px] dark:border-neutral-700 dark:bg-[#121212]">
                      ON DELETE {fk.onDelete}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === 'ddl' ? (
          <div className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Definisi DDL (Read-only preview)
              </p>
              <button
                type="button"
                onClick={handleCopyDdl}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <Copy className="h-3.5 w-3.5" />
                Salin DDL
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-neutral-200 bg-neutral-50 p-4 font-mono text-xs leading-relaxed text-neutral-900 dark:border-neutral-800 dark:bg-[#0d0d0d] dark:text-neutral-200">
              {ddlSnippet}
            </pre>
          </div>
        ) : null}
      </section>
        </>
      )}
    </AppShell>
  )
}
