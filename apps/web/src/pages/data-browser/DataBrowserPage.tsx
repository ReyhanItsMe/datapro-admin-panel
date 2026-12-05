import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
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
  columnOrderingFeature,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
  type Header,
  type RowSelectionState,
} from '@tanstack/react-table'
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Edit3,
  FileJson,
  Filter,
  GripVertical,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Table2,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import { CustomCheckbox } from '../../components/forms/CustomCheckbox'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import {
  CustomContextMenu,
  type ContextMenuItem,
} from '../../components/navigation/CustomContextMenu'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { useLongPressContext } from '../../hooks/useLongPressContext'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { explorerService, queryService } from '../../services/dataproService'
import { useSettingsStore } from '../../stores/settingsStore'
import {
  useSidebarStore,
  type ActiveEngineKind,
} from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'
import type { DatabaseTableEntryDto, TableMetadataDto } from '../../types/api'
import { quoteSqlId } from '../../utils/sqlIdentifier'

type DataRecord = Record<string, string | number | boolean | null>
type FilterOperator = 'contains' | 'equals' | 'not_equals'

const OPERATOR_OPTIONS: SelectOption<FilterOperator>[] = [
  { value: 'contains', label: 'Mengandung' },
  { value: 'equals', label: 'Sama dengan (=)' },
  { value: 'not_equals', label: 'Tidak sama (!=)' },
]

const PAGE_SIZE_OPTIONS: SelectOption<string>[] = [
  { value: '10', label: '10 / halaman' },
  { value: '25', label: '25 / halaman' },
  { value: '50', label: '50 / halaman' },
]

const ENGINE_MODE_TABS = [
  { id: 'sql' as const, label: 'SQL Table Grid', icon: Table2 },
  { id: 'mongodb' as const, label: 'MongoDB Documents', icon: FileJson },
  { id: 'redis' as const, label: 'Redis Key Browser', icon: KeyRound },
]

interface GridContextTarget {
  x: number
  y: number
  row: DataRecord
  rowIndex: number
  columnId: string
  cellValue: string
}

const dataBrowserFeatures = tableFeatures({
  columnOrderingFeature,
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
})

const colHelper = createColumnHelper<typeof dataBrowserFeatures, DataRecord>()

function toSqlLiteral(val: unknown): string {
  if (val === null || val === undefined || val === '') return 'NULL'
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL'
  if (typeof val === 'boolean') return val ? '1' : '0'
  const str = String(val)
  if (/^-?\d+(\.\d+)?$/.test(str)) return str
  return `'${str.replace(/'/g, "''")}'`
}

function buildWhereClause(
  row: DataRecord,
  metadata: TableMetadataDto | null,
  engine?: string,
): string {
  const pkCol = metadata?.columns.find((c) => c.key === 'PK')?.name
  if (pkCol && pkCol in row && row[pkCol] !== null) {
    return `${quoteSqlId(pkCol, engine)} = ${toSqlLiteral(row[pkCol])}`
  }
  const cols = Object.keys(row)
  return cols
    .map((c) =>
      row[c] === null
        ? `${quoteSqlId(c, engine)} IS NULL`
        : `${quoteSqlId(c, engine)} = ${toSqlLiteral(row[c])}`,
    )
    .join(' AND ')
}

interface SortableHeaderProps {
  header: Header<typeof dataBrowserFeatures, DataRecord, unknown>
  children: React.ReactNode
}

function SortableColumnHeader({ header, children }: SortableHeaderProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: header.column.id })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  return (
    <th
      ref={setNodeRef}
      style={style}
      className={`px-4 py-3 select-none ${
        isDragging ? 'bg-neutral-100 opacity-75 dark:bg-neutral-800' : ''
      }`}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Geser kolom ${header.column.id}`}
          className="cursor-grab touch-none rounded p-0.5 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing dark:text-neutral-500 dark:hover:text-neutral-200"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3 w-3" />
        </button>
        {children}
      </div>
    </th>
  )
}

export function DataBrowserPage() {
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
  const tablesByDatabase = useSidebarStore((state) => state.tablesByDatabase)
  const maxResultRows = useSettingsStore(
    (state) => state.settings.maxResultRows,
  )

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

  const activeConnectionEngine = useMemo(
    () => connectedConnections.find((c) => c.id === activeConnId)?.engine,
    [connectedConnections, activeConnId],
  )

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
      return (
        tablesByDatabase[`${activeConnId}::${activeDatabase}`] ?? tablesState
      )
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
  const metadata =
    activeConnId && activeTableName ? metadataState : null
  const [rowsState, setRowsState] = useState<DataRecord[]>([])
  const rows = useMemo(
    () => (activeConnId && activeTableName ? rowsState : []),
    [activeConnId, activeTableName, rowsState],
  )
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [searchText, setSearchText] = useState('')
  const [filterColumn, setFilterColumn] = useState<string>('__all__')
  const [filterOperator, setFilterOperator] =
    useState<FilterOperator>('contains')
  const [filterValue, setFilterValue] = useState('')

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [columnOrder, setColumnOrder] = useState<string[]>([])
  const [pageSize, setPageSize] = useState(25)
  const [pageIndex, setPageIndex] = useState(0)

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingOriginalRow, setEditingOriginalRow] =
    useState<DataRecord | null>(null)
  const [draftRow, setDraftRow] = useState<Record<string, string>>({})
  const [savingRow, setSavingRow] = useState(false)

  const [deleteRowsTarget, setDeleteRowsTarget] = useState<DataRecord[]>([])
  const [gridContext, setGridContext] = useState<GridContextTarget | null>(null)

  const { getItemProps: getGridContextProps } =
    useLongPressContext<Omit<GridContextTarget, 'x' | 'y'>>(
      (coords, payload) => {
        setGridContext({ x: coords.x, y: coords.y, ...payload })
      },
    )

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

  const loadTableData = useCallback(
    async (connId: string, tableName: string) => {
      if (!connId || !tableName) {
        setMetadataState(null)
        setRowsState([])
        return
      }
      const engine = connectedConnections.find((c) => c.id === connId)?.engine
      setLoading(true)
      setErrorMsg(null)
      try {
        const [meta, result] = await Promise.all([
          explorerService.getTableMetadata(
            connId,
            tableName,
            activeDatabase || undefined,
          ),
          queryService.execute(connId, {
            query: `SELECT * FROM ${quoteSqlId(tableName, engine)} LIMIT ${maxResultRows};`,
            database: activeDatabase || undefined,
            limit: maxResultRows,
          }),
        ])
        setMetadataState(meta)
        setRowsState(result.rows)
        const dataColNames = meta.columns.map((c) => c.name)
        setColumnOrder(['select', ...dataColNames, 'actions'])
        setRowSelection({})
        setPageIndex(0)
      } catch (error) {
        setErrorMsg(
          error instanceof ApiClientError
            ? error.message
            : 'Gagal memuat data tabel.',
        )
      } finally {
        setLoading(false)
      }
    },
    [activeDatabase, connectedConnections, maxResultRows],
  )

  useEffect(() => {
    if (!activeConnId || !activeTableName) return
    let cancelled = false
    Promise.all([
      explorerService.getTableMetadata(
        activeConnId,
        activeTableName,
        activeDatabase || undefined,
      ),
      queryService.execute(activeConnId, {
        query: `SELECT * FROM ${quoteSqlId(activeTableName, activeConnectionEngine)} LIMIT ${maxResultRows};`,
        database: activeDatabase || undefined,
        limit: maxResultRows,
      }),
    ])
      .then(([meta, result]) => {
        if (cancelled) return
        setMetadataState(meta)
        setRowsState(result.rows)
        const dataColNames = meta.columns.map((c) => c.name)
        setColumnOrder(['select', ...dataColNames, 'actions'])
        setRowSelection({})
        setPageIndex(0)
        setErrorMsg(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setErrorMsg(
          error instanceof ApiClientError
            ? error.message
            : 'Gagal memuat data tabel.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [
    activeConnId,
    activeConnectionEngine,
    activeDatabase,
    activeTableName,
    maxResultRows,
  ])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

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
    () =>
      databases.map((db) => ({
        value: db,
        label: db,
        icon: Database,
      })),
    [databases],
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

  const columnNames = useMemo(
    () => metadata?.columns.map((c) => c.name) ?? [],
    [metadata],
  )

  const filterColumnOptions: SelectOption<string>[] = useMemo(
    () => [
      { value: '__all__', label: 'Semua Kolom' },
      ...columnNames.map((name) => ({ value: name, label: name })),
    ],
    [columnNames],
  )

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    const fv = filterValue.trim().toLowerCase()

    return rows.filter((row) => {
      if (q) {
        const hitSearch = Object.values(row).some((val) =>
          String(val ?? '')
            .toLowerCase()
            .includes(q),
        )
        if (!hitSearch) return false
      }

      if (fv) {
        const valuesToCheck =
          filterColumn === '__all__'
            ? Object.values(row)
            : [row[filterColumn]]
        const matches = valuesToCheck.some((val) => {
          const text = String(val ?? '').toLowerCase()
          if (filterOperator === 'contains') return text.includes(fv)
          if (filterOperator === 'equals') return text === fv
          return text !== fv
        })
        if (!matches) return false
      }

      return true
    })
  }, [rows, searchText, filterColumn, filterOperator, filterValue])

  const openInsertModal = () => {
    const initialDraft: Record<string, string> = {}
    for (const col of columnNames) {
      initialDraft[col] = ''
    }
    setEditingOriginalRow(null)
    setDraftRow(initialDraft)
    setEditModalOpen(true)
  }

  const openEditModal = useCallback(
    (row: DataRecord) => {
      const initialDraft: Record<string, string> = {}
      for (const col of columnNames) {
        initialDraft[col] = row[col] === null ? '' : String(row[col] ?? '')
      }
      setEditingOriginalRow(row)
      setDraftRow(initialDraft)
      setEditModalOpen(true)
    },
    [columnNames],
  )

  const handleSaveRow = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activeConnId || !activeTableName) return

    setSavingRow(true)
    try {
      if (activeConnectionEngine === 'mongodb') {
        const docPayload: Record<string, unknown> = {}
        for (const col of columnNames) {
          if (col === '_id' && !editingOriginalRow && !draftRow[col]) continue
          if (col === '_id' && editingOriginalRow) continue
          const raw = draftRow[col] ?? ''
          if (raw === '' && !editingOriginalRow) continue
          docPayload[col] = raw
        }

        const command = editingOriginalRow
          ? {
              collection: activeTableName,
              action: 'updateOne',
              filter:
                editingOriginalRow._id !== undefined
                  ? { _id: editingOriginalRow._id }
                  : editingOriginalRow,
              update: docPayload,
            }
          : {
              collection: activeTableName,
              action: 'insertOne',
              document: docPayload,
            }

        await queryService.execute(activeConnId, {
          query: JSON.stringify(command),
          database: activeDatabase || undefined,
        })
        pushToast({
          title: editingOriginalRow
            ? 'Dokumen diperbarui'
            : 'Dokumen baru ditambahkan',
          variant: 'success',
        })
      } else if (activeConnectionEngine === 'redis') {
        const redisKey = (draftRow.key ?? '').trim()
        const redisVal = draftRow.value ?? ''
        if (!redisKey) {
          throw new Error('Nama key Redis wajib diisi.')
        }
        await queryService.execute(activeConnId, {
          query: JSON.stringify({
            command: 'SET',
            args: [redisKey, redisVal],
          }),
          database: activeDatabase || undefined,
        })
        pushToast({
          title: `Key "${redisKey}" disimpan`,
          variant: 'success',
        })
      } else {
        const quotedTable = quoteSqlId(activeTableName, activeConnectionEngine)
        if (editingOriginalRow) {
          const assignments = columnNames
            .map(
              (col) =>
                `${quoteSqlId(col, activeConnectionEngine)} = ${toSqlLiteral(draftRow[col])}`,
            )
            .join(', ')
          const whereSql = buildWhereClause(
            editingOriginalRow,
            metadata,
            activeConnectionEngine,
          )
          await queryService.execute(activeConnId, {
            query: `UPDATE ${quotedTable} SET ${assignments} WHERE ${whereSql};`,
            database: activeDatabase || undefined,
          })
          pushToast({ title: 'Baris diperbarui', variant: 'success' })
        } else {
          const nonEmptyCols = columnNames.filter(
            (col) => draftRow[col] !== undefined && draftRow[col] !== '',
          )
          const colsToInsert =
            nonEmptyCols.length > 0 ? nonEmptyCols : columnNames
          const colList = colsToInsert
            .map((c) => quoteSqlId(c, activeConnectionEngine))
            .join(', ')
          const valList = colsToInsert
            .map((c) => toSqlLiteral(draftRow[c]))
            .join(', ')
          await queryService.execute(activeConnId, {
            query: `INSERT INTO ${quotedTable} (${colList}) VALUES (${valList});`,
            database: activeDatabase || undefined,
          })
          pushToast({ title: 'Baris baru ditambahkan', variant: 'success' })
        }
      }

      setEditModalOpen(false)
      await loadTableData(activeConnId, activeTableName)
    } catch (error) {
      pushToast({
        title: 'Gagal menyimpan data',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa tipe data atau constraint kolom.',
        variant: 'error',
      })
    } finally {
      setSavingRow(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!activeConnId || !activeTableName || deleteRowsTarget.length === 0) {
      return
    }
    try {
      for (const row of deleteRowsTarget) {
        if (activeConnectionEngine === 'mongodb') {
          await queryService.execute(activeConnId, {
            query: JSON.stringify({
              collection: activeTableName,
              action: 'deleteOne',
              filter: row._id !== undefined ? { _id: row._id } : row,
            }),
            database: activeDatabase || undefined,
          })
        } else if (activeConnectionEngine === 'redis') {
          const redisKey = String(row.key ?? '')
          if (redisKey) {
            await queryService.execute(activeConnId, {
              query: JSON.stringify({
                command: 'DEL',
                args: [redisKey],
              }),
              database: activeDatabase || undefined,
            })
          }
        } else {
          const quotedTable = quoteSqlId(activeTableName, activeConnectionEngine)
          const whereSql = buildWhereClause(
            row,
            metadata,
            activeConnectionEngine,
          )
          await queryService.execute(activeConnId, {
            query: `DELETE FROM ${quotedTable} WHERE ${whereSql};`,
            database: activeDatabase || undefined,
          })
        }
      }
      pushToast({
        title: `${deleteRowsTarget.length} baris dihapus`,
        variant: 'info',
      })
      setDeleteRowsTarget([])
      await loadTableData(activeConnId, activeTableName)
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus baris',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Operasi DELETE gagal.',
        variant: 'error',
      })
    }
  }

  const columns = useMemo(
    () =>
      colHelper.columns([
        colHelper.display({
          id: 'select',
          header: ({ table }) => (
            <CustomCheckbox
              checked={table.getIsAllPageRowsSelected()}
              onChange={(checked) => table.toggleAllPageRowsSelected(checked)}
              ariaLabel="Pilih semua baris di halaman"
            />
          ),
          cell: ({ row }) => (
            <CustomCheckbox
              checked={row.getIsSelected()}
              onChange={(checked) => row.toggleSelected(checked)}
              ariaLabel="Pilih baris"
            />
          ),
        }),
        ...columnNames.map((colName) =>
          colHelper.accessor(
            (row) => (row[colName] === null ? 'NULL' : String(row[colName])),
            {
              id: colName,
              header: colName,
              cell: (info) => {
                const rawVal = info.row.original[colName]
                if (rawVal === null) {
                  return (
                    <span className="font-mono text-[11px] italic text-neutral-400">
                      NULL
                    </span>
                  )
                }
                return (
                  <span className="block max-w-xs truncate font-mono text-xs">
                    {String(rawVal)}
                  </span>
                )
              },
            },
          ),
        ),
        colHelper.display({
          id: 'actions',
          header: 'AKSI',
          cell: ({ row }) => (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => openEditModal(row.original)}
                aria-label="Edit baris"
                className="rounded p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteRowsTarget([row.original])}
                aria-label="Hapus baris"
                className="rounded p-1.5 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ),
        }),
      ]),
    [columnNames, openEditModal],
  )

  const table = useTable({
    features: dataBrowserFeatures,
    columns,
    data: filteredRows,
    state: {
      rowSelection,
      columnOrder,
      pagination: { pageIndex, pageSize },
    },
    onRowSelectionChange: setRowSelection,
    onColumnOrderChange: setColumnOrder,
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater({ pageIndex, pageSize })
          : updater
      setPageIndex(next.pageIndex)
      setPageSize(next.pageSize)
    },
  })

  const selectedCount = Object.keys(rowSelection).length

  const handleColumnDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setColumnOrder((prev) => {
      const oldIdx = prev.indexOf(String(active.id))
      const newIdx = prev.indexOf(String(over.id))
      if (oldIdx < 0 || newIdx < 0) return prev
      return arrayMove(prev, oldIdx, newIdx)
    })
  }

  const contextMenuItems: ContextMenuItem[] = gridContext
    ? [
        {
          id: 'copy-cell',
          label: 'Salin Nilai Sel',
          icon: Copy,
          onSelect: () => {
            void navigator.clipboard.writeText(gridContext.cellValue)
            pushToast({ title: 'Nilai sel disalin', variant: 'info' })
          },
        },
        {
          id: 'edit-row',
          label: 'Edit Baris Ini',
          icon: Edit3,
          onSelect: () => openEditModal(gridContext.row),
        },
        {
          id: 'delete-row',
          label: 'Hapus Baris Ini',
          icon: Trash2,
          danger: true,
          dividerBefore: true,
          onSelect: () => setDeleteRowsTarget([gridContext.row]),
        },
      ]
    : []

  return (
    <AppShell title="Data Browser">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
        <CustomTabs
          layoutId="data-browser-engine-tabs"
          items={ENGINE_MODE_TABS}
          activeId={activeEngineMode}
          onChange={setEngineOverride}
        />

        <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
          CRUD langsung ke tabel aktif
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
            Hubungkan database{' '}
            {activeEngineMode === 'mongodb'
              ? 'MongoDB'
              : activeEngineMode === 'redis'
                ? 'Redis'
                : 'SQLite / MySQL / MariaDB / PostgreSQL'}{' '}
            di halaman Connections untuk melihat dan mengedit data.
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
          <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:flex-1">
                <CustomSelect
                  value={activeConnId}
                  onChange={(val) => {
                    setManualConnId(val)
                    setManualDatabase('')
                    setManualTableName('')
                  }}
                  options={connOptions}
                  className="w-full sm:w-48"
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
                  className="w-full sm:w-48"
                />

                <div className="relative w-full sm:min-w-[180px] sm:flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value)
                      setPageIndex(0)
                    }}
                    placeholder="Cari di hasil..."
                    className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-3 pl-8 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                  />
                </div>
              </div>

              <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:shrink-0 lg:justify-end">
                {selectedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteRowsTarget(
                        table
                          .getSelectedRowModel()
                          .rows.map((r) => r.original),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus ({selectedCount})
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={loading || !activeConnId || !activeTableName}
                  onClick={() =>
                    void loadTableData(activeConnId, activeTableName)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  />
                  Segarkan
                </button>

                <button
                  type="button"
                  disabled={!activeTableName || columnNames.length === 0}
                  onClick={openInsertModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Baris
                </button>
              </div>
            </div>

            {columnNames.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <Filter className="h-3.5 w-3.5" />
                  Filter:
                </span>
                <CustomSelect
                  value={filterColumn}
                  onChange={setFilterColumn}
                  options={filterColumnOptions}
                  className="w-full min-w-[140px] sm:w-44"
                />
                <CustomSelect
                  value={filterOperator}
                  onChange={setFilterOperator}
                  options={OPERATOR_OPTIONS}
                  className="w-full min-w-[140px] sm:w-44"
                />
                <input
                  type="text"
                  value={filterValue}
                  onChange={(e) => {
                    setFilterValue(e.target.value)
                    setPageIndex(0)
                  }}
                  placeholder="Nilai filter..."
                  className="min-w-[140px] flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                />
                {filterValue || searchText ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText('')
                      setFilterValue('')
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {errorMsg ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {errorMsg}
            </div>
          ) : tables.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400">
              Database ini belum memiliki tabel.
            </div>
          ) : (
            <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
              <div className="overflow-x-auto">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleColumnDragEnd}
                >
                  <table className="w-full border-collapse text-left">
                    <thead>
                      {table.getHeaderGroups().map((group) => (
                        <tr
                          key={group.id}
                          className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                        >
                          <SortableContext
                            items={group.headers.map((h) => h.column.id)}
                            strategy={horizontalListSortingStrategy}
                          >
                            {group.headers.map((header) => {
                              const isFixed =
                                header.column.id === 'select' ||
                                header.column.id === 'actions'
                              if (isFixed) {
                                return (
                                  <th key={header.id} className="px-4 py-3">
                                    <table.FlexRender header={header} />
                                  </th>
                                )
                              }
                              return (
                                <SortableColumnHeader
                                  key={header.id}
                                  header={header}
                                >
                                  <button
                                    type="button"
                                    onClick={header.column.getToggleSortingHandler()}
                                    className="inline-flex items-center gap-1 font-mono transition hover:text-neutral-950 dark:hover:text-white"
                                  >
                                    <table.FlexRender header={header} />
                                    <ArrowDownUp className="h-3 w-3 opacity-60" />
                                  </button>
                                </SortableColumnHeader>
                              )
                            })}
                          </SortableContext>
                        </tr>
                      ))}
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {table.getRowModel().rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={columnNames.length + 2}
                            className="px-5 py-10 text-center text-xs text-neutral-500 dark:text-neutral-400"
                          >
                            Tidak ada baris data pada tabel ini.
                          </td>
                        </tr>
                      ) : (
                        table.getRowModel().rows.map((row) => (
                          <tr
                            key={row.id}
                            className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                          >
                            {row.getAllCells().map((cell) => (
                              <td
                                key={cell.id}
                                {...(cell.column.id !== 'select' &&
                                cell.column.id !== 'actions'
                                  ? getGridContextProps({
                                      row: row.original,
                                      rowIndex: row.index,
                                      columnId: cell.column.id,
                                      cellValue: String(
                                        row.original[cell.column.id] ?? '',
                                      ),
                                    })
                                  : {})}
                                className="px-4 py-3 text-xs text-neutral-700 dark:text-neutral-300"
                              >
                                <table.FlexRender cell={cell} />
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </DndContext>
              </div>

              <div className="flex flex-col items-center justify-between gap-3 border-t border-neutral-200 px-4 py-3 sm:flex-row dark:border-neutral-800">
                <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                  <span>
                    Menampilkan {table.getRowModel().rows.length} dari{' '}
                    {filteredRows.length} baris
                  </span>
                  <CustomSelect
                    value={String(pageSize)}
                    onChange={(val) => {
                      setPageSize(Number(val))
                      setPageIndex(0)
                    }}
                    options={PAGE_SIZE_OPTIONS}
                    className="w-36"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!table.getCanPreviousPage()}
                    onClick={() => table.previousPage()}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="text-xs text-neutral-600 dark:text-neutral-300">
                    Hal {pageIndex + 1} / {Math.max(1, table.getPageCount())}
                  </span>
                  <button
                    type="button"
                    disabled={!table.getCanNextPage()}
                    onClick={() => table.nextPage()}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      <CustomContextMenu
        open={Boolean(gridContext)}
        x={gridContext?.x ?? 0}
        y={gridContext?.y ?? 0}
        title={gridContext ? `${activeTableName}.${gridContext.columnId}` : ''}
        items={contextMenuItems}
        onClose={() => setGridContext(null)}
      />

      <CustomModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={
          editingOriginalRow
            ? `Edit Baris (${activeTableName})`
            : `Tambah Baris Baru (${activeTableName})`
        }
        description="Perubahan langsung disimpan ke database aktif melalui operasi driver/SQL."
      >
        <form onSubmit={handleSaveRow} className="space-y-3">
          {columnNames.map((col) => (
            <div key={col}>
              <label className="mb-1 block font-mono text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {col}
              </label>
              <input
                type="text"
                value={draftRow[col] ?? ''}
                onChange={(e) =>
                  setDraftRow((prev) => ({ ...prev, [col]: e.target.value }))
                }
                placeholder="Kosongkan untuk NULL / auto"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
              />
            </div>
          ))}
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingRow}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {savingRow ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={deleteRowsTarget.length > 0}
        onClose={() => setDeleteRowsTarget([])}
        onConfirm={() => void handleConfirmDelete()}
        title="Hapus Data Baris"
        description={`Yakin ingin menghapus ${deleteRowsTarget.length} baris dari tabel "${activeTableName}"?`}
        confirmLabel="Ya, Hapus"
      />
    </AppShell>
  )
}
