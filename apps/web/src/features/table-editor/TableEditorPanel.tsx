import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Columns3,
  Eraser,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Table2,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { useConnectionStore } from '../connection-manager/connectionStore'
import { explorerService, tableEditorService } from '../../services/dataproService'
import { ApiClientError } from '../../services/apiClient'
import { useToastStore } from '../../stores/toastStore'
import type {
  RowKeyDto,
  TableCellValue,
  TableColumnEntryDto,
  TableColumnsDto,
  TableRowsDto,
} from '../../types/api'
import { coerceCellValue, displayCellValue } from './cellValue'

type RowFormState = {
  mode: 'create' | 'edit'
  values: Record<string, string>
  key?: RowKeyDto
}

type ColumnFormState = {
  mode: 'add' | 'alter'
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string
}

const PAGE_SIZE_OPTIONS: SelectOption<string>[] = [
  { value: '25', label: '25 baris' },
  { value: '50', label: '50 baris' },
  { value: '100', label: '100 baris' },
]

function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message
  if (error instanceof Error) return error.message
  return 'Terjadi kesalahan tidak terduga.'
}

export function TableEditorPanel() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const pushToast = useToastStore((state) => state.pushToast)

  const connectedConnections = useMemo(
    () => connections.filter((connection) => connection.status === 'connected'),
    [connections],
  )

  const [connectionId, setConnectionId] = useState('')
  const [tableName, setTableName] = useState('')
  const [tables, setTables] = useState<string[]>([])
  const [columnsState, setColumnsState] = useState<TableColumnsDto | null>(null)
  const [rowsState, setRowsState] = useState<TableRowsDto | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState('50')
  const [search, setSearch] = useState('')
  const [searchDraft, setSearchDraft] = useState('')
  const [sortBy, setSortBy] = useState('')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [lastSql, setLastSql] = useState('')

  const [rowForm, setRowForm] = useState<RowFormState | null>(null)
  const [columnForm, setColumnForm] = useState<ColumnFormState | null>(null)
  const [dropColumn, setDropColumn] = useState<string | null>(null)
  const [truncateOpen, setTruncateOpen] = useState(false)
  const [deleteKey, setDeleteKey] = useState<RowKeyDto | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (connections.length === 0) {
      void loadConnections()
    }
  }, [connections.length, loadConnections])

  const effectiveConnectionId =
    connectionId || connectedConnections[0]?.id || ''

  const activeConnection = useMemo(
    () =>
      connectedConnections.find(
        (connection) => connection.id === effectiveConnectionId,
      ),
    [connectedConnections, effectiveConnectionId],
  )
  const database = activeConnection?.database

  const connectionOptions: SelectOption<string>[] = useMemo(
    () =>
      connectedConnections.map((connection) => ({
        value: connection.id,
        label: connection.name,
        description: `${connection.engine} · ${connection.database}`,
      })),
    [connectedConnections],
  )

  const tableOptions: SelectOption<string>[] = useMemo(
    () => tables.map((table) => ({ value: table, label: table })),
    [tables],
  )

  const columnByName = useMemo(() => {
    const map = new Map<string, TableColumnEntryDto>()
    for (const column of columnsState?.columns ?? []) {
      map.set(column.name, column)
    }
    return map
  }, [columnsState])

  const primaryKey = columnsState?.primaryKey ?? []

  const loadTables = useCallback(async (id: string, db?: string) => {
    const list = await explorerService.getTables(id, db)
    return list.filter((entry) => entry.type === 'table').map((entry) => entry.name)
  }, [])

  useEffect(() => {
    if (!effectiveConnectionId) return
    let cancelled = false
    loadTables(effectiveConnectionId, database)
      .then((names) => {
        if (cancelled) return
        setTables(names)
        setTableName((current) =>
          current && names.includes(current) ? current : (names[0] ?? ''),
        )
        if (names.length === 0) setError('Tidak ada tabel pada database ini.')
      })
      .catch((caught) => {
        if (cancelled) return
        setError(errorMessage(caught))
        setTables([])
        setTableName('')
      })
    return () => {
      cancelled = true
    }
  }, [effectiveConnectionId, database, loadTables])

  const fetchPage = useCallback(
    () =>
      Promise.all([
        tableEditorService.listColumns(effectiveConnectionId, tableName, database),
        tableEditorService.listRows(effectiveConnectionId, tableName, {
          database,
          page,
          pageSize: Number(pageSize),
          search: search || undefined,
          sortBy: sortBy || undefined,
          sortDir,
        }),
      ]),
    [
      effectiveConnectionId,
      tableName,
      database,
      page,
      pageSize,
      search,
      sortBy,
      sortDir,
    ],
  )

  useEffect(() => {
    if (!effectiveConnectionId || !tableName) return
    let cancelled = false
    fetchPage()
      .then(([columns, rows]) => {
        if (cancelled) return
        setColumnsState(columns)
        setRowsState(rows)
        setError('')
      })
      .catch((caught) => {
        if (!cancelled) setError(errorMessage(caught))
      })
    return () => {
      cancelled = true
    }
  }, [fetchPage, effectiveConnectionId, tableName])

  const loadData = useCallback(async () => {
    if (!effectiveConnectionId || !tableName) return
    setLoading(true)
    try {
      const [columns, rows] = await fetchPage()
      setColumnsState(columns)
      setRowsState(rows)
      setError('')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }, [fetchPage, effectiveConnectionId, tableName])

  const runMutation = async (
    action: () => Promise<{ sql: string; affectedRows: number }>,
    successTitle: string,
  ) => {
    setSubmitting(true)
    try {
      const result = await action()
      setLastSql(result.sql)
      pushToast({
        title: successTitle,
        description: `${result.affectedRows} baris terpengaruh.`,
        variant: 'success',
      })
      await loadData()
      return true
    } catch (caught) {
      pushToast({
        title: 'Operasi gagal',
        description: errorMessage(caught),
        variant: 'error',
      })
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const openCreateRow = () => {
    if (!columnsState) return
    const initial: Record<string, string> = {}
    for (const column of columnsState.columns) {
      initial[column.name] = ''
    }
    setRowForm({ mode: 'create', values: initial })
  }

  const openEditRow = (row: Record<string, TableCellValue>) => {
    if (!columnsState) return
    const values: Record<string, string> = {}
    for (const column of columnsState.columns) {
      values[column.name] = row[column.name] === null ? '' : displayCellValue(row[column.name] ?? null)
    }
    const key: RowKeyDto = {}
    for (const name of primaryKey) {
      key[name] = row[name] ?? null
    }
    setRowForm({ mode: 'edit', values, key })
  }

  const handleSubmitRow = async () => {
    if (!rowForm || !columnsState) return
    const entries = Object.entries(rowForm.values)
    if (entries.length === 0) return

    const allValues: Record<string, TableCellValue> = {}
    for (const [name, raw] of entries) {
      allValues[name] = coerceCellValue(raw, columnByName.get(name))
    }

    if (rowForm.mode === 'create') {
      const ok = await runMutation(
        () =>
          tableEditorService.insertRow(effectiveConnectionId, tableName, {
            values: allValues,
            database,
          }),
        'Baris ditambahkan',
      )
      if (ok) setRowForm(null)
      return
    }

    const changed: Record<string, TableCellValue> = {}
    for (const name of Object.keys(allValues)) {
      if (primaryKey.includes(name)) continue
      changed[name] = allValues[name] ?? null
    }
    const ok = await runMutation(
      () =>
        tableEditorService.updateRow(effectiveConnectionId, tableName, {
          key: rowForm.key ?? {},
          values: changed,
          database,
        }),
      'Baris diperbarui',
    )
    if (ok) setRowForm(null)
  }

  const handleSubmitColumn = async () => {
    if (!columnForm) return
    if (columnForm.mode === 'add') {
      const ok = await runMutation(
        () =>
          tableEditorService.addColumn(effectiveConnectionId, tableName, {
            name: columnForm.name.trim(),
            dataType: columnForm.dataType.trim() || 'TEXT',
            nullable: columnForm.nullable,
            defaultValue: columnForm.defaultValue.trim() || undefined,
            database,
          }),
        'Kolom ditambahkan',
      )
      if (ok) setColumnForm(null)
      return
    }

    const ok = await runMutation(
      () =>
        tableEditorService.alterColumn(effectiveConnectionId, tableName, columnForm.name, {
          dataType: columnForm.dataType.trim() || undefined,
          nullable: columnForm.nullable,
          database,
        }),
      'Kolom diperbarui',
    )
    if (ok) setColumnForm(null)
  }

  const cellEditorColumns = columnsState?.columns ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Table Editor
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Edit baris & kolom tanpa menulis SQL — identifier dan nilai di-quote
            sesuai engine aktif, setiap perubahan dicatat ke riwayat query.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading || !tableName}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
          <button
            type="button"
            onClick={openCreateRow}
            disabled={!columnsState}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Baris Baru
          </button>
          <button
            type="button"
            onClick={() =>
              setColumnForm({
                mode: 'add',
                name: '',
                dataType: 'TEXT',
                nullable: true,
                defaultValue: '',
              })
            }
            disabled={!tableName}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Columns3 className="h-3.5 w-3.5" />
            Kolom Baru
          </button>
          <button
            type="button"
            onClick={() => setTruncateOpen(true)}
            disabled={!tableName}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Eraser className="h-3.5 w-3.5" />
            Kosongkan
          </button>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-neutral-800 dark:bg-[#121212]">
        <CustomSelect
          label="Koneksi aktif"
          value={effectiveConnectionId}
          onChange={(value) => {
            setConnectionId(value)
            setTableName('')
            setSearch('')
            setSearchDraft('')
            setSortBy('')
            setPage(1)
          }}
          options={connectionOptions}
          placeholder="Pilih koneksi"
          size="sm"
        />
        <CustomSelect
          label="Tabel"
          value={tableName}
          onChange={(value) => {
            setTableName(value)
            setSortBy('')
            setPage(1)
          }}
          options={tableOptions}
          placeholder="Pilih tabel"
          size="sm"
          disabled={tables.length === 0}
        />
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            Cari (kolom teks)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    setPage(1)
                    setSearch(searchDraft)
                  }
                }}
                placeholder="Kata kunci..."
                className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8 pr-3 text-xs text-neutral-900 outline-none transition focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-100 dark:focus:border-neutral-600"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setPage(1)
                setSearch(searchDraft)
              }}
              className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Cari
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {connectedConnections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          Hubungkan salah satu koneksi terlebih dahulu di halaman Connections.
        </div>
      ) : !tableName ? (
        <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          Pilih tabel untuk mulai mengedit.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
            <Table2 className="h-3.5 w-3.5 text-neutral-500" />
            <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {tableName}
            </span>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {rowsState?.totalRows ?? 0} baris · PK:{' '}
              {primaryKey.length > 0 ? primaryKey.join(', ') : 'tidak ada'}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <div className="w-32">
                <CustomSelect
                  value={pageSize}
                  onChange={(value) => {
                    setPageSize(value)
                    setPage(1)
                  }}
                  options={PAGE_SIZE_OPTIONS}
                  size="sm"
                />
              </div>
            </div>
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-full border-collapse text-left text-xs">
              <thead className="bg-neutral-50 dark:bg-[#181818]">
                <tr>
                  {cellEditorColumns.map((column) => (
                    <th
                      key={column.name}
                      className="whitespace-nowrap border-b border-neutral-200 px-3 py-2 font-semibold text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSortBy(column.name)
                          setSortDir((current) =>
                            sortBy === column.name && current === 'asc' ? 'desc' : 'asc',
                          )
                          setPage(1)
                        }}
                        className="inline-flex items-center gap-1 hover:text-neutral-950 dark:hover:text-white"
                        title={`Urutkan berdasarkan ${column.name}`}
                      >
                        {column.name}
                        {column.primaryKey && (
                          <span className="rounded bg-neutral-900 px-1 text-[10px] font-bold text-white dark:bg-white dark:text-neutral-900">
                            PK
                          </span>
                        )}
                        {sortBy === column.name && (
                          <span className="text-[10px] text-neutral-500">
                            {sortDir === 'asc' ? '▲' : '▼'}
                          </span>
                        )}
                      </button>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-normal text-neutral-400">
                        <span>{column.dataType}</span>
                        {!column.nullable && <span>· NOT NULL</span>}
                        {column.unique && <span>· UNIQUE</span>}
                      </div>
                    </th>
                  ))}
                  <th className="sticky right-0 border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-right font-semibold text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {(rowsState?.rows ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={cellEditorColumns.length + 1}
                      className="px-3 py-6 text-center text-neutral-500 dark:text-neutral-400"
                    >
                      {loading ? 'Memuat baris...' : 'Belum ada baris pada tabel ini.'}
                    </td>
                  </tr>
                ) : (
                  (rowsState?.rows ?? []).map((row, index) => {
                    const rowKey: RowKeyDto = {}
                    for (const name of primaryKey) {
                      rowKey[name] = row[name] ?? null
                    }
                    return (
                      <tr
                        key={`row-${index}`}
                        className="border-b border-neutral-100 last:border-0 dark:border-neutral-800/60"
                      >
                        {cellEditorColumns.map((column) => (
                          <td
                            key={column.name}
                            className="max-w-[280px] truncate px-3 py-2 text-neutral-700 dark:text-neutral-300"
                          >
                            {displayCellValue(row[column.name] ?? null)}
                          </td>
                        ))}
                        <td className="sticky right-0 bg-white px-3 py-2 text-right dark:bg-[#121212]">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRow(row)}
                              className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white"
                              title="Edit baris"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (primaryKey.length === 0) {
                                  pushToast({
                                    title: 'Tidak bisa menghapus',
                                    description:
                                      'Tabel tanpa primary key tidak dapat dihapus per baris. Gunakan query editor.',
                                    variant: 'error',
                                  })
                                  return
                                }
                                setDeleteKey(rowKey)
                              }}
                              className="rounded-md p-1.5 text-red-500 transition hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Hapus baris"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-3 py-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <span>
              Halaman {rowsState?.page ?? page} · menampilkan{' '}
              {rowsState?.returnedRows ?? 0} baris
              {rowsState ? ` · ${rowsState.durationMs} ms` : ''}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="rounded-md border border-neutral-200 px-2 py-1 transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => current + 1)}
                disabled={
                  !rowsState ||
                  rowsState.page * Number(pageSize) >= rowsState.totalRows
                }
                className="rounded-md border border-neutral-200 px-2 py-1 transition hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      )}

      {cellEditorColumns.length > 0 && (
        <section className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Manajemen Kolom
          </h3>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            Ubah nama/tipe, atau hapus kolom. SQLite tidak mendukung perubahan
            tipe kolom secara langsung.
          </p>
          <div className="mt-3 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-neutral-500 dark:text-neutral-400">
                  <th className="py-1.5 pr-3 font-medium">Kolom</th>
                  <th className="py-1.5 pr-3 font-medium">Tipe</th>
                  <th className="py-1.5 pr-3 font-medium">Nullable</th>
                  <th className="py-1.5 pr-3 font-medium">Default</th>
                  <th className="py-1.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {cellEditorColumns.map((column) => (
                  <tr
                    key={`col-${column.name}`}
                    className="border-t border-neutral-100 dark:border-neutral-800/60"
                  >
                    <td className="py-2 pr-3 font-medium text-neutral-800 dark:text-neutral-200">
                      {column.name}
                      {column.primaryKey && (
                        <span className="ml-1.5 rounded bg-neutral-900 px-1 text-[10px] text-white dark:bg-white dark:text-neutral-900">
                          PK
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-neutral-600 dark:text-neutral-400">
                      {column.dataType}
                    </td>
                    <td className="py-2 pr-3 text-neutral-600 dark:text-neutral-400">
                      {column.nullable ? 'Ya' : 'Tidak'}
                    </td>
                    <td className="py-2 pr-3 text-neutral-600 dark:text-neutral-400">
                      {column.defaultValue || '—'}
                    </td>
                    <td className="py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setColumnForm({
                              mode: 'alter',
                              name: column.name,
                              dataType: column.dataType,
                              nullable: column.nullable,
                              defaultValue: column.defaultValue,
                            })
                          }
                          className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white"
                          title="Ubah kolom"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDropColumn(column.name)}
                          disabled={column.primaryKey}
                          className="rounded-md p-1.5 text-red-500 transition hover:bg-red-50 disabled:opacity-30 dark:hover:bg-red-950/40"
                          title={
                            column.primaryKey
                              ? 'Primary key tidak dapat dihapus dari editor'
                              : 'Hapus kolom'
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {lastSql && (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#181818]">
          <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            SQL terakhir dijalankan
          </div>
          <pre className="overflow-auto whitespace-pre-wrap break-words text-[11px] text-neutral-700 dark:text-neutral-300">
            {lastSql}
          </pre>
        </div>
      )}

      <CustomModal
        open={rowForm !== null}
        onClose={() => setRowForm(null)}
        title={rowForm?.mode === 'edit' ? 'Edit Baris' : 'Baris Baru'}
        description={
          primaryKey.length > 0
            ? `Primary key: ${primaryKey.join(', ')}`
            : 'Tabel tanpa primary key hanya mendukung penambahan baris.'
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="max-h-[60vh] space-y-3 overflow-auto pr-1">
          {(columnsState?.columns ?? []).map((column) => {
            const isKey = primaryKey.includes(column.name)
            const disabled = rowForm?.mode === 'edit' && isKey
            return (
              <div key={`form-${column.name}`}>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  {column.name}
                  <span className="rounded bg-neutral-100 px-1 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                    {column.dataType}
                  </span>
                  {isKey && (
                    <span className="rounded bg-neutral-900 px-1 text-[10px] text-white dark:bg-white dark:text-neutral-900">
                      PK
                    </span>
                  )}
                </label>
                <input
                  value={rowForm?.values[column.name] ?? ''}
                  disabled={disabled}
                  onChange={(event) =>
                    setRowForm((current) =>
                      current
                        ? {
                            ...current,
                            values: {
                              ...current.values,
                              [column.name]: event.target.value,
                            },
                          }
                        : current,
                    )
                  }
                  placeholder={column.nullable ? 'Kosongkan untuk NULL' : 'Wajib diisi'}
                  className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none transition focus:border-neutral-400 disabled:bg-neutral-100 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100 dark:disabled:bg-neutral-900"
                />
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setRowForm(null)}
            className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleSubmitRow()}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
          >
            <Save className="h-3.5 w-3.5" />
            {rowForm?.mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Baris'}
          </button>
        </div>
      </CustomModal>

      <CustomModal
        open={columnForm !== null}
        onClose={() => setColumnForm(null)}
        title={columnForm?.mode === 'alter' ? 'Ubah Kolom' : 'Kolom Baru'}
        description="Nama kolom hanya boleh huruf, angka, dan garis bawah."
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Nama kolom
            </label>
            <input
              value={columnForm?.name ?? ''}
              disabled={columnForm?.mode === 'alter'}
              onChange={(event) =>
                setColumnForm((current) =>
                  current ? { ...current, name: event.target.value } : current,
                )
              }
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400 disabled:bg-neutral-100 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100 dark:disabled:bg-neutral-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Tipe data
            </label>
            <input
              value={columnForm?.dataType ?? ''}
              onChange={(event) =>
                setColumnForm((current) =>
                  current ? { ...current, dataType: event.target.value } : current,
                )
              }
              placeholder="TEXT / INTEGER / VARCHAR(120)"
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100"
            />
          </div>
          {columnForm?.mode === 'add' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Default value (opsional)
              </label>
              <input
                value={columnForm.defaultValue}
                onChange={(event) =>
                  setColumnForm((current) =>
                    current ? { ...current, defaultValue: event.target.value } : current,
                  )
                }
                placeholder="0 / 'draft' / CURRENT_TIMESTAMP"
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100"
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
            <input
              type="checkbox"
              checked={columnForm?.nullable ?? true}
              onChange={(event) =>
                setColumnForm((current) =>
                  current ? { ...current, nullable: event.target.checked } : current,
                )
              }
              className="h-3.5 w-3.5"
            />
            Izinkan NULL
          </label>
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setColumnForm(null)}
            className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleSubmitColumn()}
            disabled={submitting || !columnForm?.name.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan
          </button>
        </div>
      </CustomModal>

      <ConfirmDialog
        open={deleteKey !== null}
        onClose={() => setDeleteKey(null)}
        onConfirm={() => {
          if (!deleteKey) return
          const key = deleteKey
          setDeleteKey(null)
          void runMutation(
            () =>
              tableEditorService.deleteRow(effectiveConnectionId, tableName, {
                key,
                database,
              }),
            'Baris dihapus',
          )
        }}
        title="Hapus baris ini?"
        description="Baris akan dihapus permanen dari tabel. Pastikan kunci baris sudah benar."
        confirmLabel="Hapus Baris"
      />

      <ConfirmDialog
        open={dropColumn !== null}
        onClose={() => setDropColumn(null)}
        onConfirm={() => {
          if (!dropColumn) return
          const column = dropColumn
          setDropColumn(null)
          void runMutation(
            () => tableEditorService.dropColumn(
              effectiveConnectionId,
              tableName,
              column,
              database,
            ),
            'Kolom dihapus',
          )
        }}
        title={`Hapus kolom ${dropColumn ?? ''}?`}
        description="ALTER TABLE DROP COLUMN bersifat permanen dan seluruh data pada kolom ini akan hilang."
        confirmLabel="Hapus Kolom"
      />

      <ConfirmDialog
        open={truncateOpen}
        onClose={() => setTruncateOpen(false)}
        onConfirm={() => {
          setTruncateOpen(false)
          void runMutation(
            () => tableEditorService.truncate(effectiveConnectionId, tableName, {
              database,
            }),
            'Tabel dikosongkan',
          )
        }}
        title={`Kosongkan tabel ${tableName}?`}
        description="Semua baris akan dihapus. Struktur tabel tetap dipertahankan."
        confirmLabel="Kosongkan Tabel"
      />
    </div>
  )
}
