import { useRef, useState } from 'react'
import {
  CheckCircle2,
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
import { MOCK_TABLE_SCHEMAS } from '../../features/database-explorer/mockMetadata'
import { AppShell } from '../../layouts/AppShell'
import { useToastStore } from '../../stores/toastStore'

type ModeTab = 'export' | 'import'
type ExportFormat = 'sql' | 'csv' | 'json' | 'tsv'

const MODE_TABS = [
  { id: 'export', label: 'Export Data', icon: Download },
  { id: 'import', label: 'Import Data', icon: UploadCloud },
] as const

const FORMAT_OPTIONS: SelectOption<ExportFormat>[] = [
  { value: 'sql', label: 'SQL Dump (.sql)', description: 'DDL + INSERT statements' },
  { value: 'csv', label: 'CSV (.csv)', description: 'Comma-separated values' },
  { value: 'json', label: 'JSON (.json)', description: 'Array of objects' },
  { value: 'tsv', label: 'TSV (.tsv)', description: 'Tab-separated values' },
]

export function ImportExportPage() {
  const connections = useConnectionStore((state) => state.connections)
  const pushToast = useToastStore((state) => state.pushToast)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [mode, setMode] = useState<ModeTab>('export')
  const [connId, setConnId] = useState<string>(connections[0]?.id ?? 'conn-pg')
  const [format, setFormat] = useState<ExportFormat>('sql')
  const [selectedTables, setSelectedTables] = useState<string[]>([
    'users',
    'orders',
  ])
  const [includeSchema, setIncludeSchema] = useState(true)
  const [progress, setProgress] = useState<number>(0)

  const [dragOver, setDragOver] = useState(false)
  const [selectedFile, setSelectedFile] = useState<{
    name: string
    sizeLabel: string
    valid: boolean
  } | null>(null)

  const connOptions: SelectOption<string>[] = connections.map((c) => ({
    value: c.id,
    label: c.name,
    description: `${c.engine} · ${c.database}`,
    icon: Server,
  }))

  const toggleTable = (tableId: string) => {
    setSelectedTables((prev) =>
      prev.includes(tableId)
        ? prev.filter((id) => id !== tableId)
        : [...prev, tableId],
    )
  }

  const handleRunExport = () => {
    if (selectedTables.length === 0) {
      pushToast({
        title: 'Pilih minimal satu tabel untuk diekspor',
        variant: 'error',
      })
      return
    }

    setProgress(35)
    window.setTimeout(() => setProgress(100), 250)

    const payload = MOCK_TABLE_SCHEMAS.filter((s) =>
      selectedTables.includes(s.id),
    )

    let content: string
    if (format === 'json') {
      content = JSON.stringify(
        payload.map((t) => ({ table: t.tableName, rows: t.sampleRows })),
        null,
        2,
      )
    } else if (format === 'sql') {
      content = payload
        .map((t) => `-- Export ${t.tableName}\nSELECT * FROM ${t.tableName};`)
        .join('\n\n')
    } else {
      const sep = format === 'tsv' ? '\t' : ','
      const rows = payload.flatMap((t) => t.sampleRows)
      const cols = rows[0] ? Object.keys(rows[0]) : []
      content = [
        cols.join(sep),
        ...rows.map((r) => cols.map((c) => String(r[c] ?? '')).join(sep)),
      ].join('\n')
    }

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `datapro-export.${format}`
    a.click()
    URL.revokeObjectURL(url)

    pushToast({
      title: `Ekspor ${format.toUpperCase()} selesai`,
      description: `${selectedTables.length} tabel berhasil diunduh.`,
      variant: 'success',
    })
  }

  const handlePickedFile = (file: File | undefined) => {
    if (!file) return
    const valid = /\.(sql|csv|json|tsv)$/i.test(file.name)
    setSelectedFile({
      name: file.name,
      sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      valid,
    })
    if (!valid) {
      pushToast({
        title: 'Format file tidak didukung',
        description: 'Gunakan format .sql, .csv, .json, atau .tsv',
        variant: 'error',
      })
    }
  }

  const handleRunImport = () => {
    if (!selectedFile || !selectedFile.valid) {
      pushToast({
        title: 'Pilih file SQL/CSV/JSON/TSV yang valid terlebih dahulu',
        variant: 'error',
      })
      return
    }
    pushToast({
      title: `Validasi & impor "${selectedFile.name}" selesai`,
      description: 'Simulasi frontend berhasil memverifikasi struktur file.',
      variant: 'success',
    })
  }

  return (
    <AppShell title="Import & Export">
      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="border-b border-neutral-200 p-4 dark:border-neutral-800">
          <CustomTabs
            layoutId="import-export-tabs"
            items={MODE_TABS}
            activeId={mode}
            onChange={setMode}
          />
        </div>

        {mode === 'export' ? (
          <div className="space-y-5 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CustomSelect
                label="Koneksi Sumber"
                value={connId}
                onChange={setConnId}
                options={connOptions}
              />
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
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {MOCK_TABLE_SCHEMAS.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 dark:border-neutral-800 dark:bg-[#171717]"
                  >
                    <CustomCheckbox
                      checked={selectedTables.includes(t.id)}
                      onChange={() => toggleTable(t.id)}
                      label={`${t.database}.${t.tableName}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            <CustomSwitch
              checked={includeSchema}
              onChange={setIncludeSchema}
              label="Sertakan Struktur DDL (CREATE TABLE)"
              description="Berlaku untuk ekspor format SQL Dump."
            />

            {progress > 0 ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span>Progres Ekspor</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full bg-neutral-950 transition-all duration-300 dark:bg-white"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunExport}
                className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor Sekarang
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5 p-5">
            <CustomSelect
              label="Koneksi Tujuan"
              value={connId}
              onChange={setConnId}
              options={connOptions}
              className="sm:w-80"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept=".sql,.csv,.json,.tsv"
              className="hidden"
              onChange={(e) => handlePickedFile(e.target.files?.[0])}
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
                handlePickedFile(e.dataTransfer.files?.[0])
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition ${
                dragOver
                  ? 'border-neutral-950 bg-neutral-100 dark:border-white dark:bg-[#1b1b1b]'
                  : 'border-neutral-300 bg-neutral-50 hover:border-neutral-500 dark:border-neutral-800 dark:bg-[#171717] dark:hover:border-neutral-600'
              }`}
            >
              <UploadCloud className="h-8 w-8 text-neutral-500 dark:text-neutral-400" />
              <p className="mt-3 text-xs font-semibold text-neutral-900 dark:text-white">
                Tarik & lepas file di sini, atau klik untuk memilih
              </p>
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                Mendukung format .sql, .csv, .json, dan .tsv
              </p>
            </div>

            {selectedFile ? (
              <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-neutral-800 dark:bg-[#171717]">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
                  <div>
                    <p className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {selectedFile.sizeLabel} ·{' '}
                      {selectedFile.valid ? 'Format valid' : 'Format ditolak'}
                    </p>
                  </div>
                </div>
                {selectedFile.valid ? (
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 dark:text-white" />
                ) : null}
              </div>
            ) : null}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunImport}
                className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Validasi & Impor
              </button>
            </div>
          </div>
        )}
      </section>
    </AppShell>
  )
}
