import { useEffect, useMemo, useRef, useState } from 'react'
import { MySQL, PostgreSQL, SQLite, sql } from '@codemirror/lang-sql'
import { format as formatSql } from 'sql-formatter'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import CodeMirror from '@uiw/react-codemirror'
import {
  AlertCircle,
  ArrowDownUp,
  Clock,
  Database,
  Download,
  GripVertical,
  History,
  Play,
  Plus,
  Server,
  BookMarked,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table2,
  X,
} from 'lucide-react'
import { ResizableSplitPane } from '../../components/common/ResizableSplitPane'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { SavedQueriesDialog } from '../../features/saved-queries/SavedQueriesDialog'
import {
  useQueryWorkspaceStore,
  type QueryTabItem,
} from '../../features/query-workspace/queryWorkspaceStore'
import { AppShell } from '../../layouts/AppShell'
import { ApiClientError } from '../../services/apiClient'
import { explorerService, queryService } from '../../services/dataproService'
import { useSettingsStore } from '../../stores/settingsStore'
import { useSidebarStore } from '../../stores/sidebarStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'
import type { DatabaseTableEntryDto } from '../../types/api'
import { quoteSqlId } from '../../utils/sqlIdentifier'

type ResultRow = Record<string, string | number | boolean | null>

interface QueryResultState {
  columns: string[]
  rows: ResultRow[]
  durationMs: number
  affectedRows?: number
  hasExecuted: boolean
  error?: string
}

type BottomPanelTab = 'results' | 'history'

const BOTTOM_TABS = [
  { id: 'results', label: 'Hasil Query', icon: Table2 },
  { id: 'history', label: 'Riwayat', icon: History },
] as const

const resultTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
})

const resultColHelper = createColumnHelper<
  typeof resultTableFeatures,
  ResultRow
>()

interface SortableQueryTabProps {
  tab: QueryTabItem
  isActive: boolean
  canClose: boolean
  onSelect: (id: string) => void
  onClose: (id: string) => void
}

function SortableQueryTab({
  tab,
  isActive,
  canClose,
  onSelect,
  onClose,
}: SortableQueryTabProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tab.id })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group inline-flex shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 py-2 text-xs font-medium transition ${
        isDragging ? 'z-20 opacity-75 shadow-sm' : ''
      } ${
        isActive
          ? 'border-neutral-200 bg-white text-neutral-950 dark:border-neutral-800 dark:bg-[#121212] dark:text-white'
          : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
      }`}
    >
      <button
        type="button"
        aria-label={`Geser ${tab.title}`}
        className="cursor-grab touch-none rounded p-0.5 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing dark:text-neutral-500 dark:hover:text-neutral-200"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3 w-3" />
      </button>

      <button
        type="button"
        onClick={() => onSelect(tab.id)}
        className="truncate pr-1"
      >
        {tab.title}
      </button>

      {canClose ? (
        <button
          type="button"
          onClick={() => onClose(tab.id)}
          aria-label={`Tutup ${tab.title}`}
          className="rounded p-0.5 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  )
}

export function QueryEditorPage() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const databasesByConnection = useSidebarStore(
    (state) => state.databasesByConnection,
  )
  const tablesByDatabase = useSidebarStore((state) => state.tablesByDatabase)
  const tablesByConnection = useSidebarStore(
    (state) => state.tablesByConnection,
  )
  const selectedConnectionId = useSidebarStore(
    (state) => state.selectedConnectionId,
  )
  const selectedDatabaseName = useSidebarStore(
    (state) => state.selectedDatabaseName,
  )

  const maxResultRows = useSettingsStore(
    (state) => state.settings.maxResultRows,
  )
  const confirmDestructiveSql = useSettingsStore(
    (state) => state.settings.confirmDestructiveSql,
  )

  const tabs = useQueryWorkspaceStore((state) => state.tabs)
  const activeTabId = useQueryWorkspaceStore((state) => state.activeTabId)
  const history = useQueryWorkspaceStore((state) => state.history)
  const setTabs = useQueryWorkspaceStore((state) => state.setTabs)
  const setActiveTabId = useQueryWorkspaceStore(
    (state) => state.setActiveTabId,
  )
  const addHistoryEntry = useQueryWorkspaceStore(
    (state) => state.addHistoryEntry,
  )
  const clearHistory = useQueryWorkspaceStore((state) => state.clearHistory)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const pushToast = useToastStore((state) => state.pushToast)

  const connectedList = useMemo(
    () => connections.filter((c) => c.status === 'connected'),
    [connections],
  )

  const [manualConnId, setManualConnId] = useState<string>('')
  const selectedConnId = useMemo(() => {
    if (manualConnId && connections.some((c) => c.id === manualConnId)) {
      return manualConnId
    }
    if (
      selectedConnectionId &&
      connections.some((c) => c.id === selectedConnectionId)
    ) {
      return selectedConnectionId
    }
    return connectedList[0]?.id ?? connections[0]?.id ?? ''
  }, [manualConnId, selectedConnectionId, connectedList, connections])

  const [quickTableValue, setQuickTableValue] = useState<string>('')
  const [bottomTab, setBottomTab] = useState<BottomPanelTab>('results')
  const [running, setRunning] = useState(false)
  const [timeoutSec, setTimeoutSec] = useState('30')
  const activeQueryIdRef = useRef<string | null>(null)
  const [result, setResult] = useState<QueryResultState>({
    columns: [],
    rows: [],
    durationMs: 0,
    hasExecuted: false,
  })
  const [destructiveConfirmOpen, setDestructiveConfirmOpen] = useState(false)

  // Visual Query Builder state
  const [builderOpen, setBuilderOpen] = useState(false)
  const [savedQueriesOpen, setSavedQueriesOpen] = useState(false)
  const [vbTable, setVbTable] = useState('')
  const [vbColumns, setVbColumns] = useState<string[]>([])
  const [vbSelectedCols, setVbSelectedCols] = useState<string[]>([])
  const [vbWhereCol, setVbWhereCol] = useState('')
  const [vbWhereOp, setVbWhereOp] = useState('=')
  const [vbWhereVal, setVbWhereVal] = useState('')
  const [vbOrderCol, setVbOrderCol] = useState('')
  const [vbOrderDir, setVbOrderDir] = useState<'ASC' | 'DESC'>('ASC')
  const [vbLimit, setVbLimit] = useState('50')

  useEffect(() => {
    void loadConnections()
  }, [loadConnections])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  )

  const activeConnection = useMemo(
    () => connections.find((c) => c.id === selectedConnId) ?? null,
    [connections, selectedConnId],
  )

  const [databasesState, setDatabasesState] = useState<string[]>([])
  const databases = useMemo(() => {
    if (!activeConnection || activeConnection.status !== 'connected') return []
    const cached = databasesByConnection[activeConnection.id]
    return cached && cached.length > 0 ? cached : databasesState
  }, [activeConnection, databasesByConnection, databasesState])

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

  const [fetchedTables, setFetchedTables] = useState<DatabaseTableEntryDto[]>([])
  const [serverHistory, setServerHistory] = useState<
    Array<{
      id: string
      connectionName: string
      sqlText: string
      durationMs: number
      rowCount: number
      executedAt: string
      ok: boolean
    }>
  >([])

  useEffect(() => {
    let cancelled = false
    queryService
      .listGlobalHistory()
      .then((list) => {
        if (!cancelled) {
          setServerHistory(
            list.map((item) => ({
              id: item.id,
              connectionName: item.connectionName,
              sqlText: item.sqlText,
              durationMs: item.durationMs,
              rowCount: item.rowCount,
              executedAt: new Date(item.executedAt).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
              ok: item.ok,
            })),
          )
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!activeConnection || activeConnection.status !== 'connected') return
    let cancelled = false
    explorerService
      .getDatabases(activeConnection.id)
      .then((dbs) => {
        if (!cancelled) setDatabasesState(dbs)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [activeConnection])

  useEffect(() => {
    if (!activeConnection || activeConnection.status !== 'connected') return
    let cancelled = false
    explorerService
      .getTables(activeConnection.id, activeDatabase || undefined)
      .then((tbls) => {
        if (!cancelled) setFetchedTables(tbls)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [activeConnection, activeDatabase])

  const connectionOptions: SelectOption<string>[] = useMemo(
    () =>
      connections.map((c) => ({
        value: c.id,
        label: c.name,
        description: `${c.engine.toUpperCase()} · ${c.status === 'connected' ? 'Terhubung' : 'Terputus'}`,
        icon: Server,
      })),
    [connections],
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

  const activeTables = useMemo(() => {
    if (!activeConnection) return []
    if (activeDatabase) {
      return (
        tablesByDatabase[`${activeConnection.id}::${activeDatabase}`] ??
        fetchedTables
      )
    }
    return tablesByConnection[activeConnection.id] ?? fetchedTables
  }, [
    activeConnection,
    activeDatabase,
    fetchedTables,
    tablesByConnection,
    tablesByDatabase,
  ])

  const effectiveVbTable = useMemo(() => {
    if (vbTable && activeTables.some((t) => t.name === vbTable)) return vbTable
    return activeTables[0]?.name ?? ''
  }, [vbTable, activeTables])

  useEffect(() => {
    if (
      !builderOpen ||
      !activeConnection ||
      activeConnection.status !== 'connected' ||
      !effectiveVbTable
    ) {
      return
    }
    let cancelled = false
    explorerService
      .getTableMetadata(
        activeConnection.id,
        effectiveVbTable,
        activeDatabase || undefined,
      )
      .then((meta) => {
        if (!cancelled) {
          const cols = meta.columns.map((c) => c.name)
          setVbColumns(cols)
          setVbSelectedCols(cols)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVbColumns([])
          setVbSelectedCols([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [builderOpen, activeConnection, effectiveVbTable, activeDatabase])

  const buildVisualSql = (): string => {
    if (!effectiveVbTable) return ''
    const qTable = quoteSqlId(effectiveVbTable, activeConnection?.engine)
    const selectList =
      vbSelectedCols.length === 0 || vbSelectedCols.length === vbColumns.length
        ? '*'
        : vbSelectedCols
            .map((c) => quoteSqlId(c, activeConnection?.engine))
            .join(', ')
    const parts = [`SELECT ${selectList}`, `FROM ${qTable}`]
    if (vbWhereCol) {
      const qCol = quoteSqlId(vbWhereCol, activeConnection?.engine)
      if (vbWhereOp === 'IS NULL' || vbWhereOp === 'IS NOT NULL') {
        parts.push(`WHERE ${qCol} ${vbWhereOp}`)
      } else if (vbWhereVal.trim() !== '') {
        const raw = vbWhereVal.trim()
        const lit =
          /^-?\d+(\.\d+)?$/.test(raw) && vbWhereOp !== 'LIKE'
            ? raw
            : `'${raw.replace(/'/g, "''")}'`
        parts.push(`WHERE ${qCol} ${vbWhereOp} ${lit}`)
      }
    }
    if (vbOrderCol) {
      parts.push(
        `ORDER BY ${quoteSqlId(vbOrderCol, activeConnection?.engine)} ${vbOrderDir}`,
      )
    }
    const lim = Number.parseInt(vbLimit, 10)
    if (Number.isFinite(lim) && lim > 0) {
      parts.push(`LIMIT ${lim}`)
    }
    return `${parts.join('\n')};`
  }

  const quickTableOptions: SelectOption<string>[] = useMemo(
    () =>
      activeTables.map((t) => ({
        value: t.name,
        label:
          activeConnection?.engine === 'mongodb'
            ? `find("${t.name}")`
            : activeConnection?.engine === 'redis'
              ? t.name === 'all_keys'
                ? 'KEYS *'
                : `GET "${t.name}"`
              : `SELECT * FROM ${t.name}`,
        description: t.type,
        icon: Table2,
      })),
    [activeConnection?.engine, activeTables],
  )

  const sqlExtension = useMemo(() => {
    const dialect =
      activeConnection?.engine === 'mysql' ||
      activeConnection?.engine === 'mariadb'
        ? MySQL
        : activeConnection?.engine === 'sqlite'
          ? SQLite
          : PostgreSQL

    const schemaMap: Record<string, string[]> = {}
    for (const tbl of activeTables) {
      schemaMap[tbl.name] = []
    }

    return sql({ dialect, schema: schemaMap })
  }, [activeConnection?.engine, activeTables])

  const resultColumns = useMemo(
    () =>
      resultColHelper.columns(
        result.columns.map((colName) =>
          resultColHelper.accessor(
            (row) => (row[colName] === null ? 'NULL' : String(row[colName])),
            {
              id: colName,
              header: colName,
            },
          ),
        ),
      ),
    [result.columns],
  )

  const resultTable = useTable({
    features: resultTableFeatures,
    columns: resultColumns,
    data: result.rows,
  })

  const updateActiveSql = (nextSql: string) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id ? { ...tab, sqlText: nextSql } : tab,
      ),
    )
  }

  const executeQueryNow = async (sqlText: string) => {
    if (!activeConnection) {
      setResult({
        columns: [],
        rows: [],
        durationMs: 0,
        hasExecuted: true,
        error:
          'Belum ada koneksi database. Tambahkan dan hubungkan koneksi di halaman Connections.',
      })
      setBottomTab('results')
      return
    }

    if (activeConnection.status !== 'connected') {
      setResult({
        columns: [],
        rows: [],
        durationMs: 0,
        hasExecuted: true,
        error: `Koneksi "${activeConnection.name}" belum terhubung. Klik "Hubungkan" di halaman Connections terlebih dahulu.`,
      })
      setBottomTab('results')
      return
    }

    if (!sqlText.trim()) {
      setResult({
        columns: [],
        rows: [],
        durationMs: 0,
        hasExecuted: true,
        error: 'Editor query kosong. Masukkan perintah SQL terlebih dahulu.',
      })
      setBottomTab('results')
      return
    }

    const queryId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    activeQueryIdRef.current = queryId
    const timeoutMs =
      Number(timeoutSec) > 0 ? Number(timeoutSec) * 1000 : undefined

    setRunning(true)
    const startedAt = performance.now()
    try {
      const res = await queryService.execute(activeConnection.id, {
        query: sqlText,
        database: activeDatabase || undefined,
        limit: maxResultRows,
        timeoutMs,
        queryId,
      })

      setResult({
        columns: res.columns,
        rows: res.rows,
        durationMs: res.durationMs,
        affectedRows: res.affectedRows,
        hasExecuted: true,
      })
      setBottomTab('results')

      addHistoryEntry({
        id: `hist-${Date.now()}`,
        connectionName: activeConnection.name,
        sqlText,
        durationMs: res.durationMs,
        rowCount: res.rowCount,
        executedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        ok: true,
      })

      pushToast({
        title: 'Query berhasil dieksekusi',
        description:
          res.columns.length > 0
            ? `${res.rowCount} baris dimuat dalam ${res.durationMs} ms.`
            : `Selesai dalam ${res.durationMs} ms (${res.affectedRows ?? 0} baris terpengaruh).`,
        variant: 'success',
      })
    } catch (error) {
      const elapsed = Math.max(1, Math.round(performance.now() - startedAt))
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Gagal mengeksekusi query pada backend.'

      setResult({
        columns: [],
        rows: [],
        durationMs: elapsed,
        hasExecuted: true,
        error: msg,
      })
      setBottomTab('results')

      addHistoryEntry({
        id: `hist-${Date.now()}`,
        connectionName: activeConnection.name,
        sqlText,
        durationMs: elapsed,
        rowCount: 0,
        executedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        ok: false,
      })

      pushToast({
        title: 'Eksekusi query gagal',
        description: msg,
        variant: 'error',
      })
    } finally {
      activeQueryIdRef.current = null
      setRunning(false)
      void queryService
        .listGlobalHistory()
        .then((list) =>
          setServerHistory(
            list.map((item) => ({
              id: item.id,
              connectionName: item.connectionName,
              sqlText: item.sqlText,
              durationMs: item.durationMs,
              rowCount: item.rowCount,
              executedAt: new Date(item.executedAt).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
              ok: item.ok,
            })),
          ),
        )
        .catch(() => {})
    }
  }

  const handleCancelQuery = async () => {
    const qId = activeQueryIdRef.current
    if (!qId || !activeConnection) return
    try {
      await queryService.cancel(activeConnection.id, qId)
      pushToast({ title: 'Permintaan pembatalan dikirim', variant: 'info' })
    } catch {
      // ignore cancel error
    }
  }

  const handleRunClick = () => {
    const lower = activeTab.sqlText.toLowerCase()
    if (confirmDestructiveSql && /\b(drop|truncate|delete)\b/.test(lower)) {
      setDestructiveConfirmOpen(true)
      return
    }
    void executeQueryNow(activeTab.sqlText)
  }

  const handleRunRef = useRef(handleRunClick)
  useEffect(() => {
    handleRunRef.current = handleRunClick
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        handleRunRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleAddTab = () => {
    const nextNumber = tabs.length + 1
    const newId = `tab-${Date.now()}`
    setTabs((prev) => [
      ...prev,
      {
        id: newId,
        title: `Query ${nextNumber}`,
        sqlText: '',
      },
    ])
    setActiveTabId(newId)
  }

  const handleCloseTab = (tabId: string) => {
    if (tabs.length <= 1) return
    const nextTabs = tabs.filter((t) => t.id !== tabId)
    setTabs(nextTabs)
    if (activeTabId === tabId && nextTabs[0]) {
      setActiveTabId(nextTabs[0].id)
    }
  }

  const handleTabDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    setTabs((prev) => {
      const oldIndex = prev.findIndex((t) => t.id === active.id)
      const newIndex = prev.findIndex((t) => t.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return prev
      return arrayMove(prev, oldIndex, newIndex)
    })
  }

  const handleFormatSql = () => {
    if (!activeTab.sqlText.trim()) return
    const language =
      activeConnection?.engine === 'mysql'
        ? 'mysql'
        : activeConnection?.engine === 'mariadb'
          ? 'mariadb'
          : activeConnection?.engine === 'sqlite'
            ? 'sqlite'
            : 'postgresql'
    try {
      const formatted = formatSql(activeTab.sqlText, {
        language,
        tabWidth: 2,
        keywordCase: 'upper',
      })
      updateActiveSql(formatted)
      pushToast({
        title: `Query dirapikan (${language.toUpperCase()})`,
        variant: 'info',
      })
    } catch {
      const fallback = activeTab.sqlText
        .replace(/\b(select|from|where|order by|group by|limit)\b/gi, (m) =>
          m.toUpperCase(),
        )
        .trim()
      updateActiveSql(fallback)
      pushToast({ title: 'Keyword SQL dirapikan', variant: 'info' })
    }
  }

  const handleExport = (format: 'csv' | 'json') => {
    if (result.rows.length === 0) {
      pushToast({ title: 'Tidak ada data untuk diekspor', variant: 'error' })
      return
    }

    let content: string
    let mime = 'application/json'
    if (format === 'json') {
      content = JSON.stringify(result.rows, null, 2)
    } else {
      mime = 'text/csv;charset=utf-8;'
      const header = result.columns.join(',')
      const body = result.rows
        .map((row) =>
          result.columns
            .map((col) => JSON.stringify(row[col] ?? ''))
            .join(','),
        )
        .join('\n')
      content = `${header}\n${body}`
    }

    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `datapro-query-result.${format}`
    anchor.click()
    URL.revokeObjectURL(url)
    pushToast({
      title: `Hasil diekspor ke ${format.toUpperCase()}`,
      variant: 'success',
    })
  }

  const mergedHistory = serverHistory.length > 0 ? serverHistory : history

  const handleClearAllHistory = async () => {
    clearHistory()
    setServerHistory([])
    try {
      await queryService.clearGlobalHistory()
    } catch {
      // ignore error
    }
  }

  return (
    <AppShell title="Query Workspace">
      {/* Toolbar */}
      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:flex-1">
          <CustomSelect
            value={selectedConnId}
            onChange={(val) => {
              setManualConnId(val)
              setManualDatabase('')
              setQuickTableValue('')
            }}
            options={connectionOptions}
            placeholder="Belum ada koneksi"
            className="w-full sm:w-56"
          />
          {databases.length > 1 ? (
            <CustomSelect
              value={activeDatabase}
              onChange={(val) => {
                setManualDatabase(val)
                setQuickTableValue('')
              }}
              options={dbOptions}
              placeholder="Pilih database"
              className="w-full sm:w-44"
            />
          ) : null}
          {quickTableOptions.length > 0 ? (
            <CustomSelect
              value={quickTableValue}
              onChange={(tableName) => {
                setQuickTableValue(tableName)
                if (activeConnection?.engine === 'mongodb') {
                  updateActiveSql(
                    JSON.stringify(
                      { collection: tableName, action: 'find', limit: 25 },
                      null,
                      2,
                    ),
                  )
                } else if (activeConnection?.engine === 'redis') {
                  updateActiveSql(
                    tableName === 'all_keys'
                      ? 'KEYS *'
                      : `GET "${tableName}"`,
                  )
                } else {
                  updateActiveSql(
                    `SELECT * FROM ${quoteSqlId(tableName, activeConnection?.engine)} LIMIT 25;`,
                  )
                }
              }}
              options={quickTableOptions}
              placeholder={
                activeConnection?.engine === 'mongodb'
                  ? 'Sisipkan query collection...'
                  : activeConnection?.engine === 'redis'
                    ? 'Sisipkan perintah Redis...'
                    : 'Sisipkan SELECT tabel...'
              }
              className="w-full sm:w-56"
            />
          ) : null}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
          {activeConnection?.engine !== 'mongodb' &&
          activeConnection?.engine !== 'redis' &&
          activeTables.length > 0 ? (
            <button
              type="button"
              onClick={() => setBuilderOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                builderOpen
                  ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Visual Builder
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setSavedQueriesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <BookMarked className="h-3.5 w-3.5" />
            Saved Queries
          </button>

          <button
            type="button"
            onClick={handleFormatSql}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Format
          </button>

          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => handleExport('json')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>

          <CustomSelect
            value={timeoutSec}
            onChange={setTimeoutSec}
            options={[
              { value: '10', label: 'Timeout 10d' },
              { value: '30', label: 'Timeout 30d' },
              { value: '60', label: 'Timeout 60d' },
              { value: '0', label: 'Tanpa Batas' },
            ]}
            className="w-32"
          />

          {running ? (
            <button
              type="button"
              onClick={() => void handleCancelQuery()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-600 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-400"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Batal
            </button>
          ) : null}

          <button
            type="button"
            disabled={running}
            onClick={handleRunClick}
            title="Jalankan query (Ctrl+Enter)"
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {running ? 'Menjalankan...' : 'Jalankan'}
            <kbd className="hidden rounded border border-neutral-700 px-1 py-0.5 font-mono text-[9px] text-neutral-300 sm:inline dark:border-neutral-300 dark:text-neutral-700">
              Ctrl+↵
            </kbd>
          </button>
        </div>
      </section>

      {/* Visual Query Builder */}
      {builderOpen && activeTables.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-neutral-950 dark:text-white">
                Visual Query Builder
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Susun kueri SELECT tanpa mengetik sintaks manual.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const sqlBuilt = buildVisualSql()
                  if (sqlBuilt) updateActiveSql(sqlBuilt)
                }}
                className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                Terapkan ke Editor
              </button>
              <button
                type="button"
                onClick={() => {
                  const sqlBuilt = buildVisualSql()
                  if (sqlBuilt) {
                    updateActiveSql(sqlBuilt)
                    void executeQueryNow(sqlBuilt)
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Play className="h-3 w-3 fill-current" />
                Terapkan & Jalankan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <CustomSelect
              label="Tabel"
              value={effectiveVbTable}
              onChange={(val) => {
                setVbTable(val)
                setVbWhereCol('')
                setVbOrderCol('')
              }}
              options={activeTables.map((t) => ({
                value: t.name,
                label: t.name,
              }))}
            />
            <CustomSelect
              label="Filter WHERE"
              value={vbWhereCol}
              onChange={setVbWhereCol}
              options={[
                { value: '', label: '(Tanpa filter)' },
                ...vbColumns.map((c) => ({ value: c, label: c })),
              ]}
            />
            <CustomSelect
              label="Operator"
              value={vbWhereOp}
              onChange={setVbWhereOp}
              options={[
                { value: '=', label: '=' },
                { value: '!=', label: '!=' },
                { value: 'LIKE', label: 'LIKE' },
                { value: '>', label: '>' },
                { value: '<', label: '<' },
                { value: 'IS NULL', label: 'IS NULL' },
                { value: 'IS NOT NULL', label: 'IS NOT NULL' },
              ]}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Nilai Filter
              </label>
              <input
                type="text"
                value={vbWhereVal}
                disabled={vbWhereOp === 'IS NULL' || vbWhereOp === 'IS NOT NULL'}
                onChange={(e) => setVbWhereVal(e.target.value)}
                placeholder="misal: active atau %mail%"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 disabled:opacity-40 dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <CustomSelect
                label="Urutkan"
                value={vbOrderCol}
                onChange={setVbOrderCol}
                options={[
                  { value: '', label: 'Default' },
                  ...vbColumns.map((c) => ({ value: c, label: c })),
                ]}
              />
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Arah / Limit
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setVbOrderDir((d) => (d === 'ASC' ? 'DESC' : 'ASC'))
                    }
                    className="rounded-lg border border-neutral-200 px-2 py-2 font-mono text-[11px] dark:border-neutral-800"
                  >
                    {vbOrderDir}
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={vbLimit}
                    onChange={(e) => setVbLimit(e.target.value)}
                    className="w-16 rounded-lg border border-neutral-200 bg-neutral-50 px-2 py-2 font-mono text-xs dark:border-neutral-800 dark:bg-[#181818]"
                  />
                </div>
              </div>
            </div>
          </div>

          {vbColumns.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
              <span className="mr-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Kolom:
              </span>
              {vbColumns.map((col) => {
                const selected = vbSelectedCols.includes(col)
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      setVbSelectedCols((prev) =>
                        prev.includes(col)
                          ? prev.filter((c) => c !== col)
                          : [...prev, col],
                      )
                    }
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition ${
                      selected
                        ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400'
                    }`}
                  >
                    {col}
                  </button>
                )
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Resizable Split Pane: CodeMirror Editor & Result Grid */}
      <ResizableSplitPane
        initialTopHeight={220}
        minTopHeight={140}
        maxTopHeight={480}
        top={(editorHeight) => (
          <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
            <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-200 bg-neutral-50 px-3 pt-2 dark:border-neutral-800 dark:bg-[#161616]">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleTabDragEnd}
              >
                <SortableContext
                  items={tabs.map((t) => t.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  {tabs.map((tab) => (
                    <SortableQueryTab
                      key={tab.id}
                      tab={tab}
                      isActive={tab.id === activeTab.id}
                      canClose={tabs.length > 1}
                      onSelect={setActiveTabId}
                      onClose={handleCloseTab}
                    />
                  ))}
                </SortableContext>
              </DndContext>

              <button
                type="button"
                onClick={handleAddTab}
                aria-label="Tab baru"
                className="mb-1 ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="text-xs">
              <CodeMirror
                value={activeTab.sqlText}
                height={`${editorHeight}px`}
                theme={resolvedTheme}
                placeholder="-- Tulis perintah SQL di sini, lalu tekan Jalankan (Ctrl+Enter)"
                extensions={[sqlExtension]}
                onChange={(value) => updateActiveSql(value)}
              />
            </div>
          </section>
        )}
        bottom={
          <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
            <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 p-4 sm:flex-row sm:items-center dark:border-neutral-800">
              <CustomTabs
                layoutId="query-bottom-tabs"
                items={BOTTOM_TABS}
                activeId={bottomTab}
                onChange={setBottomTab}
              />

              <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                {bottomTab === 'history' && mergedHistory.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleClearAllHistory()}
                    className="rounded border border-neutral-200 px-2 py-0.5 text-[11px] hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                  >
                    Bersihkan Riwayat
                  </button>
                ) : null}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {result.durationMs} ms
                </span>
                <span>{result.rows.length} baris</span>
              </div>
            </div>

            {bottomTab === 'results' ? (
              result.error ? (
                <div className="p-5">
                  <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">Query Error</p>
                      <p className="mt-1 font-mono">{result.error}</p>
                    </div>
                  </div>
                </div>
              ) : !result.hasExecuted ? (
                <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  Belum ada query yang dijalankan. Pilih koneksi terhubung, tulis
                  SQL, lalu tekan <span className="font-semibold">Jalankan</span>.
                </div>
              ) : result.columns.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-600 dark:text-neutral-300">
                  Statement berhasil dijalankan ({result.affectedRows ?? 0} baris
                  terpengaruh, {result.durationMs} ms).
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      {resultTable.getHeaderGroups().map((group) => (
                        <tr
                          key={group.id}
                          className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                        >
                          {group.headers.map((header) => (
                            <th key={header.id} className="px-4 py-3">
                              {header.isPlaceholder ? null : (
                                <button
                                  type="button"
                                  onClick={header.column.getToggleSortingHandler()}
                                  className="inline-flex items-center gap-1.5 font-mono transition hover:text-neutral-950 dark:hover:text-white"
                                >
                                  <resultTable.FlexRender header={header} />
                                  <ArrowDownUp className="h-3 w-3 opacity-60" />
                                </button>
                              )}
                            </th>
                          ))}
                        </tr>
                      ))}
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {resultTable.getRowModel().rows.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                        >
                          {row.getAllCells().map((cell) => (
                            <td
                              key={cell.id}
                              className="px-4 py-3 font-mono text-xs text-neutral-700 dark:text-neutral-300"
                            >
                              <resultTable.FlexRender cell={cell} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : mergedHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Belum ada riwayat eksekusi query.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {mergedHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                          {entry.connectionName}
                        </span>
                        <span>· {entry.executedAt}</span>
                        <span>· {entry.durationMs} ms</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            entry.ok
                              ? 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200'
                              : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                          }`}
                        >
                          {entry.ok ? `${entry.rowCount} rows` : 'Error'}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-neutral-700 dark:text-neutral-300">
                        {entry.sqlText}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        updateActiveSql(entry.sqlText)
                        setBottomTab('results')
                      }}
                      className="w-fit shrink-0 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      Muat
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        }
      />

      <ConfirmDialog
        open={destructiveConfirmOpen}
        onClose={() => setDestructiveConfirmOpen(false)}
        onConfirm={() => void executeQueryNow(activeTab.sqlText)}
        title="Konfirmasi Operasi Destruktif"
        description="Query mengandung perintah DROP, TRUNCATE, atau DELETE. Pastikan query sudah diperiksa sebelum dijalankan."
        confirmLabel="Tetap Jalankan"
      />

      <SavedQueriesDialog
        open={savedQueriesOpen}
        onClose={() => setSavedQueriesOpen(false)}
        connectionId={activeConnection?.id}
        database={activeDatabase}
        currentSql={activeTab?.sqlText ?? ''}
        onLoadSql={(nextSql) => updateActiveSql(nextSql)}
      />
    </AppShell>
  )
}
