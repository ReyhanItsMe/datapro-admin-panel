import { useMemo, useState } from 'react'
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
  Edit3,
  FileJson,
  Filter,
  GripVertical,
  KeyRound,
  Plus,
  RotateCcw,
  Search,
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
import { MOCK_TABLE_SCHEMAS } from '../../features/database-explorer/mockMetadata'
import { MongoDocumentViewer } from '../../features/document-viewer/MongoDocumentViewer'
import { RedisKeyBrowser } from '../../features/document-viewer/RedisKeyBrowser'
import { AppShell } from '../../layouts/AppShell'
import {
  useSidebarStore,
  type ActiveEngineKind,
} from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'

type DataRecord = Record<string, string | number | boolean | null>
type FilterOperator = 'contains' | 'equals' | 'not_equals'

const TABLE_OPTIONS: SelectOption<string>[] = MOCK_TABLE_SCHEMAS.map((t) => ({
  value: t.id,
  label: `${t.database}.${t.tableName}`,
  description: t.connection,
  icon: Table2,
}))

const OPERATOR_OPTIONS: SelectOption<FilterOperator>[] = [
  { value: 'contains', label: 'Mengandung' },
  { value: 'equals', label: 'Sama dengan (=)' },
  { value: 'not_equals', label: 'Tidak sama (!=)' },
]

const PAGE_SIZE_OPTIONS: SelectOption<string>[] = [
  { value: '3', label: '3 / halaman' },
  { value: '5', label: '5 / halaman' },
  { value: '10', label: '10 / halaman' },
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
  rowId: string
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

interface DraggableHeaderCellProps {
  header: Header<typeof dataBrowserFeatures, DataRecord>
  renderContent: () => React.ReactNode
}

function DraggableHeaderCell({
  header,
  renderContent,
}: DraggableHeaderCellProps) {
  const isPinnedUtility =
    header.column.id === '__select' || header.column.id === '__actions'

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: header.column.id,
    disabled: isPinnedUtility,
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  if (isPinnedUtility) {
    return (
      <th
        className={`px-4 py-3 ${
          header.column.id === '__select' ? 'w-10' : 'text-right'
        }`}
      >
        {renderContent()}
      </th>
    )
  }

  return (
    <th
      ref={setNodeRef}
      style={style}
      className={`px-4 py-3 select-none ${isDragging ? 'z-20 opacity-60' : ''}`}
    >
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Geser kolom ${header.column.id}`}
          title="Tarik untuk mengubah urutan kolom"
          className="cursor-grab touch-none rounded p-0.5 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing dark:text-neutral-500 dark:hover:text-neutral-200"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3 w-3" />
        </button>

        <button
          type="button"
          onClick={header.column.getToggleSortingHandler()}
          className="inline-flex items-center gap-1 font-mono transition hover:text-neutral-950 dark:hover:text-white"
        >
          <span>{renderContent()}</span>
          <ArrowDownUp className="h-3 w-3 opacity-60" />
        </button>
      </div>
    </th>
  )
}

export function DataBrowserPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const selectedEngineKind = useSidebarStore(
    (state) => state.selectedEngineKind,
  )
  const selectedNodeLabel = useSidebarStore((state) => state.selectedNodeLabel)
  const selectDatabaseNode = useSidebarStore(
    (state) => state.selectDatabaseNode,
  )
  const selectedNodeId = useSidebarStore((state) => state.selectedNodeId)

  const [tableId, setTableId] = useState<string>('users')
  const [gridContext, setGridContext] = useState<GridContextTarget | null>(null)
  const [rowsByTable, setRowsByTable] = useState<Record<string, DataRecord[]>>(
    () => {
      const initial: Record<string, DataRecord[]> = {}
      for (const schema of MOCK_TABLE_SCHEMAS) {
        initial[schema.id] = schema.sampleRows.map((row) => ({ ...row }))
      }
      return initial
    },
  )

  const [search, setSearch] = useState('')
  const [filterColumn, setFilterColumn] = useState<string>('all')
  const [filterOperator, setFilterOperator] =
    useState<FilterOperator>('contains')
  const [columnOrder, setColumnOrder] = useState<string[]>(() => {
    const first = MOCK_TABLE_SCHEMAS[0]
    return ['__select', ...first.columns.map((c) => c.name), '__actions']
  })
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState<string>('5')

  const [docModalRow, setDocModalRow] = useState<DataRecord | null>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [draftRecord, setDraftRecord] = useState<Record<string, string>>({})
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [singleDeleteId, setSingleDeleteId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const activeSchema = useMemo(
    () =>
      MOCK_TABLE_SCHEMAS.find((s) => s.id === tableId) ?? MOCK_TABLE_SCHEMAS[0],
    [tableId],
  )

  const columnNames = useMemo(
    () => activeSchema.columns.map((c) => c.name),
    [activeSchema.columns],
  )

  const columnFilterOptions: SelectOption<string>[] = useMemo(
    () => [
      { value: 'all', label: 'Semua Kolom' },
      ...columnNames.map((name) => ({ value: name, label: name })),
    ],
    [columnNames],
  )

  const currentRows = useMemo(
    () => rowsByTable[activeSchema.id] ?? [],
    [rowsByTable, activeSchema.id],
  )

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return currentRows

    return currentRows.filter((row) => {
      if (filterColumn === 'all') {
        return Object.values(row).some((val) =>
          String(val ?? '')
            .toLowerCase()
            .includes(query),
        )
      }

      const cellValue = String(row[filterColumn] ?? '').toLowerCase()
      if (filterOperator === 'equals') return cellValue === query
      if (filterOperator === 'not_equals') return cellValue !== query
      return cellValue.includes(query)
    })
  }, [currentRows, search, filterColumn, filterOperator])

  const openInsertModal = () => {
    const emptyDraft: Record<string, string> = {}
    for (const col of columnNames) {
      emptyDraft[col] =
        col === 'id' ? `rec-${Date.now().toString().slice(-4)}` : ''
    }
    setEditingIndex(null)
    setDraftRecord(emptyDraft)
    setEditModalOpen(true)
  }

  const openEditModal = (row: DataRecord) => {
    const idx = currentRows.findIndex((r) => r.id === row.id)
    const draft: Record<string, string> = {}
    for (const col of columnNames) {
      draft[col] = String(row[col] ?? '')
    }
    setEditingIndex(idx)
    setDraftRecord(draft)
    setEditModalOpen(true)
  }

  const columns = useMemo(
    () =>
      colHelper.columns([
        colHelper.display({
          id: '__select',
          header: ({ table }) => (
            <CustomCheckbox
              checked={table.getIsAllPageRowsSelected()}
              indeterminate={table.getIsSomePageRowsSelected()}
              onChange={(checked) => table.toggleAllPageRowsSelected(checked)}
              ariaLabel="Pilih semua baris di halaman ini"
            />
          ),
          cell: ({ row }) => (
            <CustomCheckbox
              checked={row.getIsSelected()}
              onChange={(checked) => row.toggleSelected(checked)}
              ariaLabel={`Pilih baris ${row.id}`}
            />
          ),
        }),
        ...columnNames.map((colName) =>
          colHelper.accessor((row) => String(row[colName] ?? 'NULL'), {
            id: colName,
            header: colName,
          }),
        ),
        colHelper.display({
          id: '__actions',
          header: 'AKSI',
          cell: ({ row }) => {
            const record = row.original
            const rowKey = String(record.id ?? row.id)
            return (
              <div className="flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setDocModalRow(record)}
                  title="Document Viewer (JSON)"
                  className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  <FileJson className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(record)}
                  title="Edit Record"
                  className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSingleDeleteId(rowKey)}
                  title="Hapus Record"
                  className="rounded-md p-1.5 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          },
        }),
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columnNames, currentRows],
  )

  const table = useTable({
    features: dataBrowserFeatures,
    columns,
    data: filteredRows,
    getRowId: (row, index) => String(row.id ?? index),
    initialState: {
      columnOrder,
      pagination: {
        pageIndex,
        pageSize: Number(pageSize),
      },
      rowSelection,
    },
    state: {
      columnOrder,
      pagination: {
        pageIndex,
        pageSize: Number(pageSize),
      },
      rowSelection,
    },
    onColumnOrderChange: setColumnOrder,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: (updater) => {
      const prev = { pageIndex, pageSize: Number(pageSize) }
      const next = typeof updater === 'function' ? updater(prev) : updater
      setPageIndex(next.pageIndex)
      setPageSize(String(next.pageSize))
    },
  })

  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k])
  const totalPages = Math.max(1, table.getPageCount())
  const safePageIndex = Math.min(pageIndex, totalPages - 1)

  const handleColumnDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    if (
      active.id === '__select' ||
      active.id === '__actions' ||
      over.id === '__select' ||
      over.id === '__actions'
    ) {
      return
    }

    setColumnOrder((prev) => {
      const oldIndex = prev.indexOf(String(active.id))
      const newIndex = prev.indexOf(String(over.id))
      if (oldIndex < 0 || newIndex < 0) return prev
      return arrayMove(prev, oldIndex, newIndex)
    })
  }

  const handleResetColumnOrder = () => {
    setColumnOrder(['__select', ...columnNames, '__actions'])
    pushToast({ title: 'Urutan kolom direset', variant: 'info' })
  }

  const handleSaveRecord = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextRow: DataRecord = {}
    for (const col of columnNames) {
      const raw = draftRecord[col] ?? ''
      if (raw === 'true') nextRow[col] = true
      else if (raw === 'false') nextRow[col] = false
      else nextRow[col] = raw
    }

    setRowsByTable((prev) => {
      const list = [...(prev[activeSchema.id] ?? [])]
      if (editingIndex !== null && editingIndex >= 0) {
        list[editingIndex] = nextRow
      } else {
        list.unshift(nextRow)
      }
      return { ...prev, [activeSchema.id]: list }
    })

    setEditModalOpen(false)
    pushToast({
      title:
        editingIndex !== null ? 'Record diperbarui' : 'Record baru ditambahkan',
      variant: 'success',
    })
  }

  const handleDeleteIds = (idsToDelete: string[]) => {
    setRowsByTable((prev) => ({
      ...prev,
      [activeSchema.id]: (prev[activeSchema.id] ?? []).filter(
        (row, idx) => !idsToDelete.includes(String(row.id ?? idx)),
      ),
    }))
    setRowSelection((prev) => {
      const copy = { ...prev }
      for (const id of idsToDelete) {
        delete copy[id]
      }
      return copy
    })
    pushToast({
      title: `${idsToDelete.length} record dihapus`,
      variant: 'info',
    })
  }

  const handleCopyJson = async (row: DataRecord) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(row, null, 2))
      pushToast({ title: 'JSON disalin ke clipboard', variant: 'success' })
    } catch {
      pushToast({ title: 'Gagal menyalin JSON', variant: 'error' })
    }
  }

  const gridContextItems: ContextMenuItem[] = gridContext
    ? [
        {
          id: 'ctx-edit',
          label: 'Edit Record',
          icon: Edit3,
          onSelect: () => openEditModal(gridContext.row),
        },
        {
          id: 'ctx-json',
          label: 'Lihat JSON Record',
          icon: FileJson,
          onSelect: () => setDocModalRow(gridContext.row),
        },
        ...(gridContext.columnId !== '__select' &&
        gridContext.columnId !== '__actions'
          ? [
              {
                id: 'ctx-filter',
                label: `Filter "${gridContext.columnId}" = nilai ini`,
                icon: Filter,
                onSelect: () => {
                  setFilterColumn(gridContext.columnId)
                  setFilterOperator('equals')
                  setSearch(gridContext.cellValue)
                  setPageIndex(0)
                },
              },
              {
                id: 'ctx-copy-cell',
                label: 'Salin Nilai Sel',
                icon: Copy,
                dividerBefore: true,
                onSelect: () => {
                  void navigator.clipboard.writeText(gridContext.cellValue)
                  pushToast({
                    title: `Nilai "${gridContext.cellValue}" disalin`,
                    variant: 'info',
                  })
                },
              },
            ]
          : []),
        {
          id: 'ctx-copy-row',
          label: 'Salin Baris (JSON)',
          icon: Copy,
          onSelect: () => void handleCopyJson(gridContext.row),
        },
        {
          id: 'ctx-delete',
          label: 'Hapus Record',
          icon: Trash2,
          danger: true,
          dividerBefore: true,
          onSelect: () => setSingleDeleteId(gridContext.rowId),
        },
      ]
    : []

  const handleEngineSwitch = (nextEngine: ActiveEngineKind) => {
    selectDatabaseNode(selectedNodeId, selectedNodeLabel, nextEngine)
  }

  return (
    <AppShell title="Data Browser">
      {/* Engine Mode Switcher (SQL / MongoDB / Redis) */}
      <section className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <CustomTabs
          layoutId="data-browser-engine-tabs"
          items={ENGINE_MODE_TABS}
          activeId={selectedEngineKind}
          onChange={handleEngineSwitch}
        />
        <span className="truncate font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
          Objek: {selectedNodeLabel}
        </span>
      </section>

      {selectedEngineKind === 'mongodb' ? (
        <MongoDocumentViewer />
      ) : selectedEngineKind === 'redis' ? (
        <RedisKeyBrowser />
      ) : (
        <>
          {/* Top Controls */}
      <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <CustomSelect
            value={tableId}
            onChange={(nextId) => {
              const nextSchema =
                MOCK_TABLE_SCHEMAS.find((s) => s.id === nextId) ??
                MOCK_TABLE_SCHEMAS[0]
              setTableId(nextId)
              setFilterColumn('all')
              setColumnOrder([
                '__select',
                ...nextSchema.columns.map((c) => c.name),
                '__actions',
              ])
              setRowSelection({})
              setPageIndex(0)
            }}
            options={TABLE_OPTIONS}
            className="sm:w-72"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetColumnOrder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Kolom
            </button>

            {selectedIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Terpilih ({selectedIds.length})
              </button>
            ) : null}

            <button
              type="button"
              onClick={openInsertModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Plus className="h-3.5 w-3.5" />
              Insert Record
            </button>
          </div>
        </div>

        {/* Filter Row (All Custom Controls) */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <CustomSelect
              value={filterColumn}
              onChange={(val) => {
                setFilterColumn(val)
                setPageIndex(0)
              }}
              options={columnFilterOptions}
            />
          </div>

          <div className="sm:col-span-3">
            <CustomSelect
              value={filterOperator}
              onChange={(val) => {
                setFilterOperator(val)
                setPageIndex(0)
              }}
              options={OPERATOR_OPTIONS}
              disabled={filterColumn === 'all'}
            />
          </div>

          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPageIndex(0)
              }}
              placeholder="Cari atau filter nilai record..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-neutral-500"
            />
          </div>
        </div>
      </section>

      {/* Data Grid (TanStack Table v9 + dnd-kit Column Reorder) */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="border-b border-neutral-200 bg-neutral-50/70 px-4 py-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-400">
          Tarik ikon grip untuk menggeser kolom · Klik kanan baris/sel untuk menu konteks.
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleColumnDragEnd}
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr
                    key={group.id}
                    className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                  >
                    <SortableContext
                      items={columnOrder}
                      strategy={horizontalListSortingStrategy}
                    >
                      {group.headers.map((header) => (
                        <DraggableHeaderCell
                          key={header.id}
                          header={header}
                          renderContent={() =>
                            header.isPlaceholder ? null : (
                              <table.FlexRender header={header} />
                            )
                          }
                        />
                      ))}
                    </SortableContext>
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columnOrder.length}
                      className="px-4 py-10 text-center text-xs text-neutral-500 dark:text-neutral-400"
                    >
                      Tidak ada record yang cocok.
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition ${
                        row.getIsSelected()
                          ? 'bg-neutral-100/80 dark:bg-[#1c1c1c]'
                          : 'hover:bg-neutral-50 dark:hover:bg-[#171717]'
                      }`}
                    >
                      {row.getAllCells().map((cell) => (
                        <td
                          key={cell.id}
                          onContextMenu={(e) => {
                            e.preventDefault()
                            setGridContext({
                              x: e.clientX,
                              y: e.clientY,
                              row: row.original,
                              rowId: String(row.original.id ?? row.id),
                              columnId: cell.column.id,
                              cellValue: String(
                                row.original[cell.column.id] ?? '',
                              ),
                            })
                          }}
                          className="max-w-[200px] truncate px-4 py-3 font-mono text-xs text-neutral-700 dark:text-neutral-300"
                        >
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DndContext>

        {/* Custom Pagination Footer */}
        <div className="flex flex-col justify-between gap-3 border-t border-neutral-200 px-4 py-3 sm:flex-row sm:items-center dark:border-neutral-800">
          <div className="flex items-center gap-3">
            <CustomSelect
              size="sm"
              value={pageSize}
              onChange={(val) => {
                setPageSize(val)
                setPageIndex(0)
              }}
              options={PAGE_SIZE_OPTIONS}
              className="w-36"
            />
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              Total {filteredRows.length} record
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              Halaman {safePageIndex + 1} dari {totalPages}
            </span>
            <button
              type="button"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
              aria-label="Halaman berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Document Viewer Modal */}
      <CustomModal
        open={Boolean(docModalRow)}
        onClose={() => setDocModalRow(null)}
        title="Document Viewer (JSON)"
        description={`Tabel ${activeSchema.database}.${activeSchema.tableName}`}
      >
        {docModalRow ? (
          <div className="space-y-3">
            <pre className="max-h-80 overflow-auto rounded-xl border border-neutral-200 bg-neutral-50 p-4 font-mono text-xs text-neutral-900 dark:border-neutral-800 dark:bg-[#0d0d0d] dark:text-neutral-200">
              {JSON.stringify(docModalRow, null, 2)}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleCopyJson(docModalRow)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Copy className="h-3.5 w-3.5" />
                Salin JSON
              </button>
            </div>
          </div>
        ) : null}
      </CustomModal>

      {/* Insert / Edit Record Modal */}
      <CustomModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={editingIndex !== null ? 'Edit Record' : 'Insert Record Baru'}
        description={`Target: ${activeSchema.database}.${activeSchema.tableName}`}
      >
        <form onSubmit={handleSaveRecord} className="space-y-3">
          {columnNames.map((col) => (
            <div key={col}>
              <label className="mb-1 block font-mono text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {col}
              </label>
              <input
                type="text"
                value={draftRecord[col] ?? ''}
                onChange={(e) =>
                  setDraftRecord((prev) => ({ ...prev, [col]: e.target.value }))
                }
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-neutral-500"
              />
            </div>
          ))}

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Simpan Record
            </button>
          </div>
        </form>
      </CustomModal>

      {/* Confirm Bulk Delete */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={() => handleDeleteIds(selectedIds)}
        title="Hapus Record Terpilih"
        description={`Anda akan menghapus ${selectedIds.length} record secara permanen dari tampilan tabel ${activeSchema.tableName}.`}
        confirmLabel="Hapus Semua"
      />

      {/* Confirm Single Delete */}
      <ConfirmDialog
        open={Boolean(singleDeleteId)}
        onClose={() => setSingleDeleteId(null)}
        onConfirm={() => {
          if (singleDeleteId) {
            handleDeleteIds([singleDeleteId])
          }
        }}
        title="Hapus Record"
        description={`Yakin ingin menghapus record "${singleDeleteId ?? ''}" dari tabel ${activeSchema.tableName}?`}
        confirmLabel="Ya, Hapus"
      />

      <CustomContextMenu
        open={Boolean(gridContext)}
        x={gridContext?.x ?? 0}
        y={gridContext?.y ?? 0}
        title={
          gridContext
            ? `${activeSchema.tableName} · ${gridContext.columnId === '__select' || gridContext.columnId === '__actions' ? `Baris #${gridContext.rowId}` : gridContext.columnId}`
            : undefined
        }
        items={gridContextItems}
        onClose={() => setGridContext(null)}
      />
        </>
      )}
    </AppShell>
  )
}
