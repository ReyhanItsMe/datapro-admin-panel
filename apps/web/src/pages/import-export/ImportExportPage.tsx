import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Server,
  UploadCloud,
} from 'lucide-react'
import { CustomCheckbox } from '../../components/forms/CustomCheckbox'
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
import type { DatabaseTableEntryDto } from '../../types/api'
import { quoteSqlId } from '../../utils/sqlIdentifier'

type ModeTab = 'export' | 'import'
type ExportFormat = 'sql' | 'csv' | 'json' | 'tsv'

const MODE_TABS = [
  { id: 'export', label: 'Export Data', icon: Download },
  { id: 'import', label: 'Import Data', icon: UploadCloud },
] as const

const FORMAT_OPTIONS: SelectOption<ExportFormat>[] = [
  { value: 'sql', label: 'SQL Dump (.sql)', description: 'INSERT statements' },
  { value: 'csv', label: 'CSV (.csv)', description: 'Comma-separated values' },
  { value: 'json', label: 'JSON (.json)', description: 'Array of objects' },
  { value: 'tsv', label: 'TSV (.tsv)', description: 'Tab-separated values' },
]

export function ImportExportPage() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const selectedConnectionId = useSidebarStore(
    (state) => state.selectedConnectionId,
  )
  const selectedDatabaseName = useSidebarStore(
    (state) => state.selectedDatabaseName,
  )
  const databasesByConnection = useSidebarStore(
    (state) => state.databasesByConnection,
  )
  const pushToast = useToastStore((state) => state.pushToast)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const connectedConnections = useMemo(
    () => connections.filter((c) => c.status === 'connected'),
    [connections],
  )

  const [mode, setMode] = useState<ModeTab>('export')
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
  const tables = useMemo(
    () => (activeConnId ? tablesState : []),
    [activeConnId, tablesState],
  )
  const [format, setFormat] = useState<ExportFormat>('sql')
  const [selectedTables, setSelectedTables] = useState<string[]>([])
  const [includeSchema, setIncludeSchema] = useState(true)
  const [exporting, setExporting] = useState(false)

  const [dragOver, setDragOver] = useState(false)
  const [selectedFile, setSelectedFile] = useState<{
    name: string
    sizeLabel: string
    valid: boolean
    rawText: string
  } | null>(null)
  const [importing, setImporting] = useState(false)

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
        if (!cancelled) {
          setTablesState(list)
          setSelectedTables(list.map((t) => t.name))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTablesState([])
          setSelectedTables([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, activeDatabase])

  const dbOptions: SelectOption<string>[] = useMemo(
    () =>
      databases.map((db) => ({
        value: db,
        label: db,
        icon: Database,
      })),
    [databases],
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

  const toggleTable = (tableName: string) => {
    setSelectedTables((prev) =>
      prev.includes(tableName)
        ? prev.filter((name) => name !== tableName)
        : [...prev, tableName],
    )
  }

  const handleRunExport = async () => {
    if (!activeConnId || selectedTables.length === 0) {
      pushToast({
        title: 'Pilih minimal satu tabel untuk diekspor',
        variant: 'error',
      })
      return
    }

    setExporting(true)
    try {
      const collected: Record<string, Array<Record<string, unknown>>> = {}
      const sqlBlocks: string[] = []

      for (const tableName of selectedTables) {
        const quotedTable = quoteSqlId(tableName, activeConnectionEngine)
        const res = await queryService.execute(activeConnId, {
          query: `SELECT * FROM ${quotedTable} LIMIT 5000;`,
          database: activeDatabase || undefined,
          limit: 5000,
        })
        collected[tableName] = res.rows

        if (format === 'sql') {
          if (includeSchema) {
            const meta = await explorerService.getTableMetadata(
              activeConnId,
              tableName,
              activeDatabase || undefined,
            )
            const colsDef = meta.columns
              .map(
                (c) =>
                  `  ${quoteSqlId(c.name, activeConnectionEngine)} ${c.dataType}`,
              )
              .join(',\n')
            sqlBlocks.push(
              `CREATE TABLE IF NOT EXISTS ${quotedTable} (\n${colsDef}\n);`,
            )
          }
          for (const row of res.rows) {
            const cols = Object.keys(row)
              .map((c) => quoteSqlId(c, activeConnectionEngine))
              .join(', ')
            const vals = Object.values(row)
              .map((v) =>
                v === null
                  ? 'NULL'
                  : typeof v === 'number'
                    ? String(v)
                    : `'${String(v).replace(/'/g, "''")}'`,
              )
              .join(', ')
            sqlBlocks.push(
              `INSERT INTO ${quotedTable} (${cols}) VALUES (${vals});`,
            )
          }
        }
      }

      let content = ''
      if (format === 'json') {
        content = JSON.stringify(collected, null, 2)
      } else if (format === 'csv' || format === 'tsv') {
        const sep = format === 'csv' ? ',' : '\t'
        const parts: string[] = []
        for (const [tableName, tableRows] of Object.entries(collected)) {
          if (tableRows.length === 0) continue
          const cols = Object.keys(tableRows[0])
          parts.push(`# Table: ${tableName}`)
          parts.push(cols.join(sep))
          for (const row of tableRows) {
            parts.push(
              cols
                .map((c) =>
                  format === 'csv'
                    ? JSON.stringify(row[c] ?? '')
                    : String(row[c] ?? ''),
                )
                .join(sep),
            )
          }
        }
        content = parts.join('\n')
      } else {
        content = sqlBlocks.join('\n')
      }

      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `datapro-export-${Date.now()}.${format}`
      anchor.click()
      URL.revokeObjectURL(url)

      pushToast({
        title: `Ekspor ${format.toUpperCase()} selesai`,
        description: `${selectedTables.length} tabel diekspor dari database aktif.`,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal mengekspor data',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa koneksi aktif.',
        variant: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return
    const valid = /\.(sql|csv|json|tsv)$/i.test(file.name)
    const reader = new FileReader()
    reader.onload = () => {
      setSelectedFile({
        name: file.name,
        sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        valid,
        rawText: typeof reader.result === 'string' ? reader.result : '',
      })
    }
    reader.readAsText(file)
  }

  const handleRunSqlImport = async () => {
    if (!activeConnId || !selectedFile?.valid) return
    if (!selectedFile.name.toLowerCase().endsWith('.sql')) {
      pushToast({
        title: 'Import langsung saat ini baru mendukung file .sql',
        variant: 'error',
      })
      return
    }
    setImporting(true)
    try {
      await queryService.execute(activeConnId, {
        query: selectedFile.rawText,
        database: activeDatabase || undefined,
      })
      pushToast({
        title: 'Import SQL selesai',
        description: `${selectedFile.name} berhasil dijalankan ke database aktif.`,
        variant: 'success',
      })
      setSelectedFile(null)
    } catch (error) {
      pushToast({
        title: 'Gagal menjalankan import SQL',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa sintaks SQL pada file.',
        variant: 'error',
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <AppShell title="Import & Export">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Import & Export Data
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Ekspor tabel asli ke SQL/CSV/JSON/TSV dan jalankan import skrip
            `.sql` ke koneksi aktif.
          </p>
        </div>

        <CustomTabs
          layoutId="import-export-tabs"
          items={MODE_TABS}
          activeId={mode}
          onChange={setMode}
        />
      </div>

      {connectedConnections.length === 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-10 text-center dark:border-neutral-800 dark:bg-[#121212]">
          <Database className="mx-auto h-8 w-8 text-neutral-400 dark:text-neutral-500" />
          <p className="mt-3 text-sm font-medium text-neutral-950 dark:text-white">
            Belum ada koneksi database yang terhubung
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Hubungkan database SQLite di halaman Connections sebelum melakukan
            ekspor atau impor.
          </p>
          <Link
            to={ROUTES.CONNECTIONS}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Buka Connections
          </Link>
        </section>
      ) : mode === 'export' ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomSelect
                label="Koneksi Sumber"
                value={activeConnId}
                onChange={(val) => {
                  setManualConnId(val)
                  setManualDatabase('')
                }}
                options={connOptions}
              />
              {databases.length > 1 ? (
                <CustomSelect
                  label="Database Target"
                  value={activeDatabase}
                  onChange={setManualDatabase}
                  options={dbOptions}
                  placeholder="Pilih database"
                />
              ) : null}
              <CustomSelect
                label="Format Output"
                value={format}
                onChange={setFormat}
                options={FORMAT_OPTIONS}
              />
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Pilih Tabel ({selectedTables.length} dipilih)
              </p>
              {tables.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-200 p-4 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  Belum ada tabel pada database ini.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {tables.map((schema) => (
                    <label
                      key={schema.name}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-[#171717]"
                    >
                      <CustomCheckbox
                        checked={selectedTables.includes(schema.name)}
                        onChange={() => toggleTable(schema.name)}
                        label={schema.name}
                      />
                      <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                        {schema.type}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <CustomSwitch
              checked={includeSchema}
              onChange={setIncludeSchema}
              label="Sertakan Struktur DDL (CREATE TABLE)"
              description="Khusus format SQL Dump (.sql)."
            />
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                Ringkasan Export
              </h3>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Data diambil langsung dari database aktif saat tombol ditekan.
              </p>
            </div>

            <button
              type="button"
              disabled={exporting || selectedTables.length === 0}
              onClick={() => void handleRunExport()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Mengekspor...' : `Unduh ${format.toUpperCase()}`}
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="mb-4 max-w-xs">
            <CustomSelect
              label="Koneksi Tujuan"
              value={activeConnId}
              onChange={setManualConnId}
              options={connOptions}
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".sql,.csv,.json,.tsv"
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              handleFilePicked(e.dataTransfer.files?.[0])
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition ${
              dragOver
                ? 'border-neutral-950 bg-neutral-100 dark:border-white dark:bg-[#1c1c1c]'
                : 'border-neutral-300 bg-neutral-50/60 hover:border-neutral-500 dark:border-neutral-700 dark:bg-[#161616] dark:hover:border-neutral-500'
            }`}
          >
            <FileSpreadsheet className="mx-auto h-8 w-8 text-neutral-500 dark:text-neutral-400" />
            <p className="mt-3 text-sm font-medium text-neutral-950 dark:text-white">
              Tarik & lepas file `.sql` di sini, atau klik untuk memilih
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Eksekusi langsung mendukung file `.sql` ke database aktif.
            </p>
          </div>

          {selectedFile ? (
            <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#171717]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-neutral-900 dark:text-white" />
                <div>
                  <p className="text-xs font-semibold text-neutral-950 dark:text-white">
                    {selectedFile.name} ({selectedFile.sizeLabel})
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {selectedFile.valid
                      ? 'File siap dijalankan'
                      : 'Ekstensi file tidak didukung'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={!selectedFile.valid || importing}
                onClick={() => void handleRunSqlImport()}
                className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                {importing ? 'Mengimpor...' : 'Jalankan Import SQL'}
              </button>
            </div>
          ) : null}
        </section>
      )}
    </AppShell>
  )
}
