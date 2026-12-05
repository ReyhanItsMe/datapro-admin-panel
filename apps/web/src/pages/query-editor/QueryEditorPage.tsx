import { useEffect, useMemo, useRef, useState } from 'react'
import { MySQL, PostgreSQL, SQLite, sql } from '@codemirror/lang-sql'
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
  Download,
  GripVertical,
  History,
  Play,
  Plus,
  Server,
  Sparkles,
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
import { MOCK_TABLE_SCHEMAS } from '../../features/database-explorer/mockMetadata'
import { AppShell } from '../../layouts/AppShell'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'

interface QueryTab {
  id: string
  title: string
  sqlText: string
}

type ResultRow = Record<string, string | number | boolean | null>

interface QueryResultState {
  columns: string[]
  rows: ResultRow[]
  durationMs: number
  error?: string
}

interface QueryHistoryEntry {
  id: string
  connectionName: string
  sqlText: string
  durationMs: number
  rowCount: number
  executedAt: string
  ok: boolean
}

type BottomPanelTab = 'results' | 'history'

const PRESET_OPTIONS: SelectOption<string>[] = [
  { value: 'users', label: 'Preset: SELECT users' },
  { value: 'orders', label: 'Preset: SELECT orders' },
  { value: 'connections', label: 'Preset: SELECT connections' },
  { value: 'error', label: 'Preset: Simulasi Error SQL' },
]

const PRESET_SQL: Record<string, string> = {
  users:
    'SELECT id, username, email, role, is_active, created_at\nFROM users\nORDER BY created_at DESC\nLIMIT 25;',
  orders:
    "SELECT id, customer_name, package_name, total_idr, status\nFROM orders\nWHERE status = 'paid'\nORDER BY total_idr DESC;",
  connections:
    'SELECT id, label, adapter, host, ssl_enabled\nFROM connections;',
  error: 'SELECT * FROM tabel_tidak_ditemukan WHERE invalid_syntax == 1;',
}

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

function evaluateMockSql(queryText: string): QueryResultState {
  const trimmed = queryText.trim()
  const lower = trimmed.toLowerCase()

  if (!trimmed) {
    return {
      columns: [],
      rows: [],
      durationMs: 0,
      error: 'Editor query kosong. Masukkan perintah SQL terlebih dahulu.',
    }
  }

  if (
    lower.includes('tabel_tidak_ditemukan') ||
    lower.includes('invalid_syntax')
  ) {
    return {
      columns: [],
      rows: [],
      durationMs: 6,
      error:
        'ERROR 42P01: relation "tabel_tidak_ditemukan" does not exist near "invalid_syntax".',
    }
  }

  const matchedSchema =
    MOCK_TABLE_SCHEMAS.find((s) => lower.includes(s.tableName)) ??
    MOCK_TABLE_SCHEMAS[0]

  const rows = matchedSchema.sampleRows
  const columns = rows.length > 0 ? Object.keys(rows[0]) : []

  return {
    columns,
    rows,
    durationMs: Math.floor(5 + Math.random() * 14),
  }
}

interface SortableQueryTabProps {
  tab: QueryTab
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
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const pushToast = useToastStore((state) => state.pushToast)

  const [selectedConnId, setSelectedConnId] = useState<string>(
    connections[0]?.id ?? 'conn-pg',
  )
  const [presetValue, setPresetValue] = useState<string>('users')
  const [tabs, setTabs] = useState<QueryTab[]>([
    {
      id: 'tab-1',
      title: 'Query 1',
      sqlText: PRESET_SQL.users,
    },
    {
      id: 'tab-2',
      title: 'Orders Report',
      sqlText: PRESET_SQL.orders,
    },
    {
      id: 'tab-3',
      title: 'Connections',
      sqlText: PRESET_SQL.connections,
    },
  ])
  const [activeTabId, setActiveTabId] = useState<string>('tab-1')
  const [bottomTab, setBottomTab] = useState<BottomPanelTab>('results')
  const [result, setResult] = useState<QueryResultState>(() =>
    evaluateMockSql(PRESET_SQL.users),
  )
  const [history, setHistory] = useState<QueryHistoryEntry[]>([
    {
      id: 'hist-1',
      connectionName: 'Local PostgreSQL',
      sqlText: PRESET_SQL.users,
      durationMs: 11,
      rowCount: 6,
      executedAt: 'Baru saja',
      ok: true,
    },
  ])
  const [destructiveConfirmOpen, setDestructiveConfirmOpen] = useState(false)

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
    () => connections.find((c) => c.id === selectedConnId) ?? connections[0],
    [connections, selectedConnId],
  )

  const connectionOptions: SelectOption<string>[] = useMemo(
    () =>
      connections.map((c) => ({
        value: c.id,
        label: c.name,
        description: `${c.engine.toUpperCase()} · ${c.database}`,
        icon: Server,
      })),
    [connections],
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
    for (const table of MOCK_TABLE_SCHEMAS) {
      schemaMap[table.tableName] = table.columns.map((c) => c.name)
    }

    return sql({ dialect, schema: schemaMap })
  }, [activeConnection?.engine])

  const resultColumns = useMemo(
    () =>
      resultColHelper.columns(
        result.columns.map((colName) =>
          resultColHelper.accessor((row) => String(row[colName] ?? 'NULL'), {
            id: colName,
            header: colName,
          }),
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

  const executeQueryNow = (sqlText: string) => {
    const nextResult = evaluateMockSql(sqlText)
    setResult(nextResult)
    setBottomTab('results')

    setHistory((prev) => [
      {
        id: `hist-${Date.now()}`,
        connectionName: activeConnection?.name ?? 'Localhost',
        sqlText,
        durationMs: nextResult.durationMs,
        rowCount: nextResult.rows.length,
        executedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        ok: !nextResult.error,
      },
      ...prev.slice(0, 14),
    ])

    if (nextResult.error) {
      pushToast({
        title: 'Eksekusi query gagal',
        description: nextResult.error,
        variant: 'error',
      })
    } else {
      pushToast({
        title: 'Query berhasil dieksekusi',
        description: `${nextResult.rows.length} baris dimuat dalam ${nextResult.durationMs} ms.`,
        variant: 'success',
      })
    }
  }

  const handleRunClick = () => {
    const lower = activeTab.sqlText.toLowerCase()
    if (/\b(drop|truncate|delete)\b/.test(lower)) {
      setDestructiveConfirmOpen(true)
      return
    }
    executeQueryNow(activeTab.sqlText)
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
        sqlText: 'SELECT * FROM users LIMIT 10;',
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
    const formatted = activeTab.sqlText
      .replace(/\b(select|from|where|order by|group by|limit)\b/gi, (m) =>
        m.toUpperCase(),
      )
      .trim()
    updateActiveSql(formatted)
    pushToast({ title: 'Keyword SQL dirapikan', variant: 'info' })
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

  return (
    <AppShell title="Query Workspace">
      {/* Toolbar */}
      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <CustomSelect
            value={selectedConnId}
            onChange={setSelectedConnId}
            options={connectionOptions}
            className="sm:w-56"
          />
          <CustomSelect
            value={presetValue}
            onChange={(val) => {
              setPresetValue(val)
              if (PRESET_SQL[val]) {
                updateActiveSql(PRESET_SQL[val])
              }
            }}
            options={PRESET_OPTIONS}
            className="sm:w-52"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            onClick={handleRunClick}
            title="Jalankan query (Ctrl+Enter)"
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Jalankan
            <kbd className="hidden rounded border border-neutral-700 px-1 py-0.5 font-mono text-[9px] text-neutral-300 sm:inline dark:border-neutral-300 dark:text-neutral-700">
              Ctrl+↵
            </kbd>
          </button>
        </div>
      </section>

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
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {history.map((entry) => (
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
        onConfirm={() => executeQueryNow(activeTab.sqlText)}
        title="Konfirmasi Operasi Destruktif"
        description="Query mengandung perintah DROP, TRUNCATE, atau DELETE. Pastikan query sudah diperiksa sebelum dijalankan."
        confirmLabel="Tetap Jalankan"
      />
    </AppShell>
  )
}
