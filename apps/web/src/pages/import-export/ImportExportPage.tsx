import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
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
import {
  explorerService,
  transferService,
} from '../../services/dataproService'
import { useSidebarStore } from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'
import type { DatabaseTableEntryDto } from '../../types/api'

type ModeTab = 'export' | 'import'
type ExportFormat = 'sql' | 'csv' | 'json' | 'tsv' | 'xml' | 'xlsx'
type ImportFormat = 'sql' | 'csv' | 'tsv' | 'json' | 'xlsx'

const MODE_TABS = [
  { id: 'export', label: 'Export Data', icon: Download },
  { id: 'import', label: 'Import Data', icon: UploadCloud },
] as const

const FORMAT_OPTIONS: SelectOption<ExportFormat>[] = [
  { value: 'sql', label: 'SQL Dump (.sql)', description: 'INSERT statements' },
  { value: 'csv', label: 'CSV (.csv)', description: 'Comma-separated values' },
  { value: 'json', label: 'JSON (.json)', description: 'Array of objects' },
  { value: 'tsv', label: 'TSV (.tsv)', description: 'Tab-separated values' },
  { value: 'xml', label: 'XML (.xml)', description: 'Structured XML dataset' },
  {
    value: 'xlsx',
    label: 'Excel Workbook (.xlsx)',
    description: 'Multi-sheet Excel XLSX (server)',
  },
]

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function detectImportFormat(filename: string): ImportFormat | null {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.sql')) return 'sql'
  if (lower.endsWith('.csv')) return 'csv'
  if (lower.endsWith('.tsv')) return 'tsv'
  if (lower.endsWith('.json')) return 'json'
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'xlsx'
  return null
}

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
  const [importTargetTable, setImportTargetTable] = useState('')
  const [targetTableColumns, setTargetTableColumns] = useState<string[]>([])
  const [parsingPreview, setParsingPreview] = useState(false)
  const [selectedFile, setSelectedFile] = useState<{
    name: string
    sizeLabel: string
    format: ImportFormat | null
    valid: boolean
    rawText?: string
    contentBase64?: string
    rowCount: number
    previewRows: Array<Record<string, unknown>>
    sheets: string[]
    activeSheet: string
    parseError?: string
  } | null>(null)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState<string | null>(null)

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
      const blob = await transferService.exportBlob({
        connectionId: activeConnId,
        database: activeDatabase || undefined,
        tables: selectedTables,
        format,
        includeSchema,
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `datapro-export-${Date.now()}.${format}`
      anchor.click()
      URL.revokeObjectURL(url)

      pushToast({
        title: `Ekspor ${format.toUpperCase()} selesai`,
        description: `${selectedTables.length} tabel diekspor melalui server.`,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal mengekspor data',
        description:
          error instanceof Error
            ? error.message
            : 'Periksa koneksi aktif.',
        variant: 'error',
      })
    } finally {
      setExporting(false)
    }
  }

  const effectiveImportTable = useMemo(
    () =>
      importTargetTable ||
      tables.find((t) => t.type === 'table')?.name ||
      '',
    [importTargetTable, tables],
  )

  useEffect(() => {
    if (!activeConnId || !effectiveImportTable || mode !== 'import') return
    let cancelled = false
    explorerService
      .getTableMetadata(
        activeConnId,
        effectiveImportTable,
        activeDatabase || undefined,
      )
      .then((meta) => {
        if (!cancelled) {
          setTargetTableColumns(meta.columns.map((c) => c.name))
        }
      })
      .catch(() => {
        if (!cancelled) setTargetTableColumns([])
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId, effectiveImportTable, activeDatabase, mode])

  const loadPreviewFromServer = async (params: {
    name: string
    sizeLabel: string
    format: ImportFormat
    rawText?: string
    contentBase64?: string
    sheetName?: string
  }) => {
    setParsingPreview(true)
    try {
      const preview = await transferService.importPreview({
        format: params.format,
        tableName: effectiveImportTable || undefined,
        sheetName: params.sheetName,
        content: params.rawText,
        contentBase64: params.contentBase64,
      })
      const emptyTabular =
        params.format !== 'sql' && preview.rowCount === 0
      setSelectedFile({
        name: params.name,
        sizeLabel: params.sizeLabel,
        format: params.format,
        valid: !emptyTabular,
        rawText: params.rawText,
        contentBase64: params.contentBase64,
        rowCount: preview.rowCount,
        previewRows: preview.previewRows,
        sheets: preview.sheets,
        activeSheet: preview.activeSheet,
        parseError: emptyTabular
          ? 'File atau worksheet tidak berisi baris data yang valid.'
          : undefined,
      })
    } catch (error) {
      setSelectedFile({
        name: params.name,
        sizeLabel: params.sizeLabel,
        format: params.format,
        valid: false,
        rawText: params.rawText,
        contentBase64: params.contentBase64,
        rowCount: 0,
        previewRows: [],
        sheets: [],
        activeSheet: '',
        parseError:
          error instanceof ApiClientError
            ? error.message
            : 'Gagal mem-parsing file di server.',
      })
    } finally {
      setParsingPreview(false)
    }
  }

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return
    const detectedFormat = detectImportFormat(file.name)
    const sizeLabel = `${Math.max(1, Math.round(file.size / 1024))} KB`

    if (!detectedFormat) {
      setSelectedFile({
        name: file.name,
        sizeLabel,
        format: null,
        valid: false,
        rowCount: 0,
        previewRows: [],
        sheets: [],
        activeSheet: '',
        parseError:
          'Ekstensi file tidak didukung. Gunakan .sql, .xlsx, .xls, .csv, .tsv, atau .json.',
      })
      return
    }

    if (detectedFormat === 'xlsx') {
      const reader = new FileReader()
      reader.onload = () => {
        if (!(reader.result instanceof ArrayBuffer)) return
        const contentBase64 = arrayBufferToBase64(reader.result)
        void loadPreviewFromServer({
          name: file.name,
          sizeLabel,
          format: 'xlsx',
          contentBase64,
        })
      }
      reader.readAsArrayBuffer(file)
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const rawText = typeof reader.result === 'string' ? reader.result : ''
      void loadPreviewFromServer({
        name: file.name,
        sizeLabel,
        format: detectedFormat,
        rawText,
      })
    }
    reader.readAsText(file)
  }

  const handleSheetChange = (sheetName: string) => {
    if (!selectedFile || selectedFile.format !== 'xlsx') return
    void loadPreviewFromServer({
      name: selectedFile.name,
      sizeLabel: selectedFile.sizeLabel,
      format: 'xlsx',
      contentBase64: selectedFile.contentBase64,
      sheetName,
    })
  }

  const handleRunServerImport = async () => {
    if (!activeConnId || !selectedFile?.valid || !selectedFile.format) return
    const importFmt = selectedFile.format

    if (importFmt !== 'sql' && !effectiveImportTable) {
      pushToast({
        title: 'Pilih tabel tujuan untuk import tabular',
        variant: 'error',
      })
      return
    }

    setImporting(true)
    setImportProgress('Memproses import di server (batch hingga 10.000 baris)...')
    try {
      const result = await transferService.importServer({
        connectionId: activeConnId,
        database: activeDatabase || undefined,
        format: importFmt,
        tableName: importFmt === 'sql' ? undefined : effectiveImportTable,
        sheetName:
          importFmt === 'xlsx' && selectedFile.activeSheet
            ? selectedFile.activeSheet
            : undefined,
        content: selectedFile.rawText,
        contentBase64: selectedFile.contentBase64,
      })

      pushToast({
        title: 'Import data selesai',
        description: `${selectedFile.name} (${result.importedRows} baris) berhasil diimpor via server.`,
        variant: 'success',
      })
      setSelectedFile(null)
    } catch (error) {
      pushToast({
        title: 'Gagal menjalankan import data',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa format file atau sintaks SQL.',
        variant: 'error',
      })
    } finally {
      setImporting(false)
      setImportProgress(null)
    }
  }

  const tableOptions: SelectOption<string>[] = useMemo(
    () =>
      tables
        .filter((t) => t.type === 'table')
        .map((t) => ({
          value: t.name,
          label: t.name,
        })),
    [tables],
  )

  const sheetOptions: SelectOption<string>[] = useMemo(
    () =>
      (selectedFile?.sheets ?? []).map((sheet) => ({
        value: sheet,
        label: sheet,
      })),
    [selectedFile?.sheets],
  )

  return (
    <AppShell title="Import & Export">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Import & Export Data
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Ekspor & impor seluruh format (`.sql`, `.xlsx`, `.csv`, `.tsv`,
            `.json`, `.xml`) langsung melalui API server.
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
            Hubungkan minimal satu database di halaman Connections sebelum
            melakukan ekspor atau impor.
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
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Pilih Tabel ({selectedTables.length} dipilih)
                </p>
                {tables.length > 0 ? (
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTables(tables.map((t) => t.name))
                      }
                      className="text-neutral-600 underline hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTables([])}
                      className="text-neutral-600 underline hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                    >
                      Kosongkan
                    </button>
                  </div>
                ) : null}
              </div>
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
                Seluruh format diproses & di-generate oleh server langsung dari
                database aktif.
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
          <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CustomSelect
              label="Koneksi Tujuan"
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
            {tableOptions.length > 0 ? (
              <CustomSelect
                label="Tabel Tujuan (CSV / TSV / JSON / Excel)"
                value={importTargetTable || tableOptions[0]?.value || ''}
                onChange={setImportTargetTable}
                options={tableOptions}
              />
            ) : null}
            {sheetOptions.length > 1 && selectedFile ? (
              <CustomSelect
                label="Worksheet Excel"
                value={selectedFile.activeSheet}
                onChange={handleSheetChange}
                options={sheetOptions}
              />
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".sql,.csv,.json,.tsv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              handleFilePicked(e.target.files?.[0])
              e.target.value = ''
            }}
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
              {parsingPreview
                ? 'Mem-parsing file di server...'
                : 'Tarik & lepas file `.sql`, `.xlsx`, `.xls`, `.csv`, `.tsv`, atau `.json` di sini'}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              File dipratinjau & divalidasi kolomnya di server sebelum dikirim
              dalam batch hingga 10.000 baris.
            </p>
          </div>

          {selectedFile ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#171717]">
                <div className="flex items-center gap-3">
                  {selectedFile.valid ? (
                    <CheckCircle2 className="h-5 w-5 text-neutral-900 dark:text-white" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-red-500" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-neutral-950 dark:text-white">
                      {selectedFile.name} ({selectedFile.sizeLabel})
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {selectedFile.parseError
                        ? selectedFile.parseError
                        : selectedFile.format !== 'sql' &&
                            selectedFile.rowCount > 0
                          ? `${selectedFile.rowCount} baris siap diimpor via server`
                          : selectedFile.valid
                            ? `Skrip SQL (${selectedFile.rowCount} baris) siap dijalankan`
                            : 'Ekstensi file tidak didukung'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!selectedFile.valid || importing || parsingPreview}
                  onClick={() => void handleRunServerImport()}
                  className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  {importing
                    ? (importProgress ?? 'Mengimpor...')
                    : 'Jalankan Import'}
                </button>
              </div>

              {selectedFile.previewRows.length > 0 ? (
                (() => {
                  const fileCols = Object.keys(selectedFile.previewRows[0])
                  const matchedCols =
                    targetTableColumns.length > 0
                      ? fileCols.filter((c) => targetTableColumns.includes(c))
                      : fileCols
                  const unmatchedCols =
                    targetTableColumns.length > 0
                      ? fileCols.filter((c) => !targetTableColumns.includes(c))
                      : []
                  return (
                    <div className="space-y-2 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-neutral-950 dark:text-white">
                          Preview & Validasi Kolom Server (5 baris pertama)
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                            {matchedCols.length} kolom cocok
                          </span>
                          {unmatchedCols.length > 0 ? (
                            <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                              Diabaikan: {unmatchedCols.join(', ')}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="border-b border-neutral-200 font-mono text-neutral-500 dark:border-neutral-800">
                            <tr>
                              {fileCols.map((c) => (
                                <th key={c} className="px-2.5 py-1.5">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                            {selectedFile.previewRows.map((r, rIdx) => (
                              <tr key={rIdx}>
                                {fileCols.map((c) => (
                                  <td
                                    key={c}
                                    className="max-w-[160px] truncate px-2.5 py-1.5 font-mono text-neutral-700 dark:text-neutral-300"
                                  >
                                    {String(r[c] ?? '')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )
                })()
              ) : null}
            </div>
          ) : null}
        </section>
      )}
    </AppShell>
  )
}
