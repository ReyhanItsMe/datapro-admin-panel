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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Columns3,
  GripVertical,
  KeyRound,
  Link2,
  ListTree,
  Plus,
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
import {
  MOCK_TABLE_SCHEMAS,
  type ColumnMeta,
  type ForeignKeyMeta,
  type IndexMeta,
} from '../../features/database-explorer/mockMetadata'
import { AppShell } from '../../layouts/AppShell'
import { useToastStore } from '../../stores/toastStore'

type StructureTab = 'columns' | 'indexes' | 'relations'

interface EditableTableState {
  id: string
  tableName: string
  database: string
  columns: ColumnMeta[]
  indexes: IndexMeta[]
  foreignKeys: ForeignKeyMeta[]
}

const STRUCTURE_TABS = [
  { id: 'columns', label: 'Kolom & Urutan', icon: Columns3 },
  { id: 'indexes', label: 'Index', icon: ListTree },
  { id: 'relations', label: 'Relasi / FK', icon: Link2 },
] as const

const DATA_TYPE_OPTIONS: SelectOption<string>[] = [
  { value: 'varchar(120)', label: 'varchar(120)' },
  { value: 'text', label: 'text' },
  { value: 'int', label: 'int' },
  { value: 'bigint', label: 'bigint' },
  { value: 'boolean', label: 'boolean' },
  { value: 'timestamptz', label: 'timestamptz' },
  { value: 'uuid', label: 'uuid' },
]

const KEY_OPTIONS: SelectOption<'NONE' | 'PK' | 'UK' | 'FK'>[] = [
  { value: 'NONE', label: 'Tanpa Key' },
  { value: 'PK', label: 'Primary Key (PK)' },
  { value: 'UK', label: 'Unique Key (UK)' },
  { value: 'FK', label: 'Foreign Key (FK)' },
]

interface SortableColumnRowProps {
  column: ColumnMeta
  onDelete: (name: string) => void
}

function SortableColumnRow({ column, onDelete }: SortableColumnRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.name })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#171717] ${
        isDragging ? 'z-20 opacity-75 shadow-md' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Geser kolom ${column.name}`}
          className="cursor-grab touch-none rounded p-1 text-neutral-400 hover:text-neutral-700 active:cursor-grabbing dark:text-neutral-500 dark:hover:text-neutral-200"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
              {column.name}
            </span>
            <span className="rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-700 dark:border-neutral-700 dark:bg-[#121212] dark:text-neutral-300">
              {column.dataType}
            </span>
            {column.key ? (
              <span className="inline-flex items-center gap-0.5 rounded bg-neutral-950 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                <KeyRound className="h-2.5 w-2.5" />
                {column.key}
              </span>
            ) : null}
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
              {column.nullable ? 'NULL' : 'NOT NULL'}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            Default: <span className="font-mono">{column.defaultValue}</span>
            {column.comment ? ` · ${column.comment}` : ''}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onDelete(column.name)}
        aria-label={`Hapus kolom ${column.name}`}
        className="w-fit rounded-lg p-2 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function StructurePage() {
  const pushToast = useToastStore((state) => state.pushToast)

  const [tables, setTables] = useState<EditableTableState[]>(() =>
    MOCK_TABLE_SCHEMAS.map((s) => ({
      id: s.id,
      tableName: s.tableName,
      database: s.database,
      columns: [...s.columns],
      indexes: [...s.indexes],
      foreignKeys: [...s.foreignKeys],
    })),
  )
  const [activeTableId, setActiveTableId] = useState<string>('users')
  const [activeTab, setActiveTab] = useState<StructureTab>('columns')

  const [addColumnOpen, setAddColumnOpen] = useState(false)
  const [newColName, setNewColName] = useState('')
  const [newColType, setNewColType] = useState('varchar(120)')
  const [newColKey, setNewColKey] = useState<'NONE' | 'PK' | 'UK' | 'FK'>('NONE')
  const [newColNullable, setNewColNullable] = useState(true)
  const [newColDefault, setNewColDefault] = useState('-')

  const [createTableOpen, setCreateTableOpen] = useState(false)
  const [newTableName, setNewTableName] = useState('')
  const [newTableDb, setNewTableDb] = useState('datapro_core')

  const [dropTableConfirm, setDropTableConfirm] = useState(false)
  const [dropColName, setDropColName] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const activeTable = useMemo(
    () => tables.find((t) => t.id === activeTableId) ?? tables[0],
    [tables, activeTableId],
  )

  const tableOptions: SelectOption<string>[] = useMemo(
    () =>
      tables.map((t) => ({
        value: t.id,
        label: `${t.database}.${t.tableName}`,
        description: `${t.columns.length} kolom`,
        icon: Table2,
      })),
    [tables],
  )

  const handleColumnDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id || !activeTable) return

    setTables((prev) =>
      prev.map((tbl) => {
        if (tbl.id !== activeTable.id) return tbl
        const oldIdx = tbl.columns.findIndex((c) => c.name === active.id)
        const newIdx = tbl.columns.findIndex((c) => c.name === over.id)
        if (oldIdx < 0 || newIdx < 0) return tbl
        return { ...tbl, columns: arrayMove(tbl.columns, oldIdx, newIdx) }
      }),
    )
    pushToast({ title: 'Urutan kolom diperbarui', variant: 'info' })
  }

  const handleAddColumn = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleaned = newColName.trim()
    if (!cleaned || !activeTable) return

    if (activeTable.columns.some((c) => c.name === cleaned)) {
      pushToast({ title: 'Nama kolom sudah ada', variant: 'error' })
      return
    }

    setTables((prev) =>
      prev.map((tbl) =>
        tbl.id === activeTable.id
          ? {
              ...tbl,
              columns: [
                ...tbl.columns,
                {
                  name: cleaned,
                  dataType: newColType,
                  nullable: newColNullable,
                  defaultValue: newColDefault || '-',
                  key: newColKey === 'NONE' ? null : newColKey,
                  comment: 'Kolom baru',
                },
              ],
            }
          : tbl,
      ),
    )
    setNewColName('')
    setAddColumnOpen(false)
    pushToast({
      title: `Kolom "${cleaned}" ditambahkan`,
      variant: 'success',
    })
  }

  const handleCreateTable = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleaned = newTableName.trim().toLowerCase().replace(/\s+/g, '_')
    if (!cleaned) return

    const id = `tbl-${Date.now()}`
    setTables((prev) => [
      ...prev,
      {
        id,
        tableName: cleaned,
        database: newTableDb.trim() || 'datapro_core',
        columns: [
          {
            name: 'id',
            dataType: 'uuid',
            nullable: false,
            defaultValue: 'gen_random_uuid()',
            key: 'PK',
            comment: 'Primary key',
          },
          {
            name: 'created_at',
            dataType: 'timestamptz',
            nullable: false,
            defaultValue: 'now()',
            key: null,
            comment: 'Timestamp',
          },
        ],
        indexes: [
          {
            name: `${cleaned}_pkey`,
            columns: 'id',
            type: 'UNIQUE',
            unique: true,
          },
        ],
        foreignKeys: [],
      },
    ])
    setActiveTableId(id)
    setNewTableName('')
    setCreateTableOpen(false)
    pushToast({ title: `Tabel "${cleaned}" dibuat`, variant: 'success' })
  }

  const handleDropTable = () => {
    if (!activeTable || tables.length <= 1) {
      pushToast({
        title: 'Sisakan minimal satu tabel di workspace',
        variant: 'error',
      })
      return
    }
    const next = tables.filter((t) => t.id !== activeTable.id)
    setTables(next)
    setActiveTableId(next[0].id)
    pushToast({
      title: `Tabel "${activeTable.tableName}" dihapus`,
      variant: 'info',
    })
  }

  const handleDropColumn = (colName: string) => {
    if (!activeTable) return
    setTables((prev) =>
      prev.map((tbl) =>
        tbl.id === activeTable.id
          ? {
              ...tbl,
              columns: tbl.columns.filter((c) => c.name !== colName),
            }
          : tbl,
      ),
    )
    pushToast({ title: `Kolom "${colName}" dihapus`, variant: 'info' })
  }

  return (
    <AppShell title="Structure Manager">
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <CustomSelect
            value={activeTable?.id ?? ''}
            onChange={setActiveTableId}
            options={tableOptions}
            className="sm:w-72"
          />
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Alter struktur, tambah kolom, dan atur ulang posisi kolom.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreateTableOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Buat Tabel
          </button>

          <button
            type="button"
            onClick={() => setAddColumnOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Kolom
          </button>

          <button
            type="button"
            onClick={() => setDropTableConfirm(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Drop Tabel
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="border-b border-neutral-200 p-4 dark:border-neutral-800">
          <CustomTabs
            layoutId="structure-tabs"
            items={STRUCTURE_TABS}
            activeId={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {activeTab === 'columns' && activeTable ? (
          <div className="space-y-3 p-5">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Tarik ikon grip untuk mengubah urutan kolom pada tabel{' '}
              <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                {activeTable.tableName}
              </span>
              .
            </p>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleColumnDragEnd}
            >
              <SortableContext
                items={activeTable.columns.map((c) => c.name)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {activeTable.columns.map((col) => (
                    <SortableColumnRow
                      key={col.name}
                      column={col}
                      onDelete={setDropColName}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        ) : null}

        {activeTab === 'indexes' && activeTable ? (
          <div className="divide-y divide-neutral-200 p-5 dark:divide-neutral-800">
            {activeTable.indexes.map((idx) => (
              <div
                key={idx.name}
                className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                    {idx.name}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                    Kolom: {idx.columns} · {idx.type}
                  </p>
                </div>
                <span className="rounded border border-neutral-200 px-2 py-0.5 text-[10px] font-medium dark:border-neutral-800">
                  {idx.unique ? 'UNIQUE' : 'NON-UNIQUE'}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === 'relations' && activeTable ? (
          <div className="p-5">
            {activeTable.foreignKeys.length === 0 ? (
              <p className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Belum ada foreign key constraint pada tabel ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeTable.foreignKeys.map((fk) => (
                  <div
                    key={fk.name}
                    className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#171717]"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                        {fk.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                        {fk.column} → {fk.referencesTable}.{fk.referencesColumn}
                      </p>
                    </div>
                    <span className="rounded border border-neutral-200 px-2 py-0.5 font-mono text-[10px] dark:border-neutral-800">
                      ON DELETE {fk.onDelete}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Modal Tambah Kolom */}
      <CustomModal
        open={addColumnOpen}
        onClose={() => setAddColumnOpen(false)}
        title="Tambah Kolom Baru"
        description={`Target tabel: ${activeTable?.tableName ?? ''}`}
      >
        <form onSubmit={handleAddColumn} className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Kolom
            </label>
            <input
              type="text"
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="phone_number"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CustomSelect
              label="Tipe Data"
              value={newColType}
              onChange={setNewColType}
              options={DATA_TYPE_OPTIONS}
            />
            <CustomSelect
              label="Constraint Key"
              value={newColKey}
              onChange={setNewColKey}
              options={KEY_OPTIONS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nilai Default
            </label>
            <input
              type="text"
              value={newColDefault}
              onChange={(e) => setNewColDefault(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
            />
          </div>

          <CustomSwitch
            checked={newColNullable}
            onChange={setNewColNullable}
            label="Izinkan NULL"
          />

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setAddColumnOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Simpan Kolom
            </button>
          </div>
        </form>
      </CustomModal>

      {/* Modal Buat Tabel */}
      <CustomModal
        open={createTableOpen}
        onClose={() => setCreateTableOpen(false)}
        title="Buat Tabel Baru"
      >
        <form onSubmit={handleCreateTable} className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Tabel
            </label>
            <input
              type="text"
              required
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="invoices"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Database
            </label>
            <input
              type="text"
              value={newTableDb}
              onChange={(e) => setNewTableDb(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setCreateTableOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Buat Tabel
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={dropTableConfirm}
        onClose={() => setDropTableConfirm(false)}
        onConfirm={handleDropTable}
        title="Drop Tabel"
        description={`Yakin ingin menghapus tabel "${activeTable?.tableName ?? ''}" beserta seluruh kolom dan index-nya?`}
        confirmLabel="Drop Tabel"
      />

      <ConfirmDialog
        open={Boolean(dropColName)}
        onClose={() => setDropColName(null)}
        onConfirm={() => {
          if (dropColName) handleDropColumn(dropColName)
        }}
        title="Hapus Kolom"
        description={`Hapus kolom "${dropColName ?? ''}" dari tabel ${activeTable?.tableName ?? ''}?`}
        confirmLabel="Hapus Kolom"
      />
    </AppShell>
  )
}
