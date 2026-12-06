import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  GitCompareArrows,
  Play,
} from 'lucide-react'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { useConnectionStore } from '../connection-manager/connectionStore'
import { explorerService, schemaDiffService } from '../../services/dataproService'
import { ApiClientError } from '../../services/apiClient'
import { useToastStore } from '../../stores/toastStore'
import { ROUTES } from '../../router/routes'
import type { SchemaDiffDto } from '../../types/api'

function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message
  if (error instanceof Error) return error.message
  return 'Terjadi kesalahan tidak terduga.'
}

export function SchemaDiffPanel() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const pushToast = useToastStore((state) => state.pushToast)

  const connectedConnections = useMemo(
    () => connections.filter((connection) => connection.status === 'connected'),
    [connections],
  )

  const [sourceConnectionId, setSourceConnectionId] = useState('')
  const [targetConnectionId, setTargetConnectionId] = useState('')
  const [sourceTable, setSourceTable] = useState('')
  const [targetTable, setTargetTable] = useState('')
  const [sourceTables, setSourceTables] = useState<string[]>([])
  const [targetTables, setTargetTables] = useState<string[]>([])
  const [diff, setDiff] = useState<SchemaDiffDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (connections.length === 0) void loadConnections()
  }, [connections.length, loadConnections])

  const defaultConnectionId = connectedConnections[0]?.id ?? ''
  const effectiveSourceId = sourceConnectionId || defaultConnectionId
  const effectiveTargetId = targetConnectionId || defaultConnectionId

  const connectionOptions: SelectOption<string>[] = useMemo(
    () =>
      connectedConnections.map((connection) => ({
        value: connection.id,
        label: connection.name,
        description: `${connection.engine} · ${connection.database}`,
      })),
    [connectedConnections],
  )

  const loadTableList = useCallback(
    (connectionId: string) => {
      const database = connectedConnections.find((c) => c.id === connectionId)?.database
      return explorerService
        .getTables(connectionId, database)
        .then((tables) =>
          tables.filter((t) => t.type === 'table').map((t) => t.name),
        )
    },
    [connectedConnections],
  )

  useEffect(() => {
    if (!effectiveSourceId) return
    let cancelled = false
    loadTableList(effectiveSourceId)
      .then((names) => {
        if (cancelled) return
        setSourceTables(names)
        setSourceTable(names[0] ?? '')
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(errorMessage(caught))
      })
    return () => {
      cancelled = true
    }
  }, [effectiveSourceId, loadTableList])

  useEffect(() => {
    if (!effectiveTargetId) return
    let cancelled = false
    loadTableList(effectiveTargetId)
      .then((names) => {
        if (cancelled) return
        setTargetTables(names)
        setTargetTable(names[1] ?? names[0] ?? '')
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(errorMessage(caught))
      })
    return () => {
      cancelled = true
    }
  }, [effectiveTargetId, loadTableList])

  const runCompare = async () => {
    if (!effectiveSourceId || !sourceTable || !targetTable) {
      setError('Pilih koneksi sumber, tabel sumber, dan tabel target terlebih dahulu.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const result = await schemaDiffService.compare(effectiveSourceId, {
        source: { table: sourceTable },
        target: {
          table: targetTable,
          connectionId: effectiveTargetId,
        },
      })
      setDiff(result)
    } catch (caught) {
      setError(errorMessage(caught))
      setDiff(null)
    } finally {
      setLoading(false)
    }
  }

  const copyDdl = async () => {
    if (!diff || diff.ddlPreview.length === 0) return
    try {
      await navigator.clipboard.writeText(diff.ddlPreview.join('\n'))
      pushToast({ title: 'DDL disalin', variant: 'success' })
    } catch {
      pushToast({
        title: 'Gagal menyalin',
        description: 'Browser menolak akses clipboard.',
        variant: 'error',
      })
    }
  }

  const changeCount = diff
    ? diff.columns.added.length +
      diff.columns.removed.length +
      diff.columns.changed.length
    : 0

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
          Schema Diff
        </h2>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          Bandingkan struktur dua tabel — termasuk lintas koneksi — lalu tinjau
          pratinjau DDL sebelum menjalankannya manual di Query Workspace.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            Sumber
          </h3>
          <CustomSelect
            label="Koneksi sumber"
            value={effectiveSourceId}
            onChange={(value) => {
              setSourceConnectionId(value)
              setDiff(null)
            }}
            options={connectionOptions}
            placeholder="Pilih koneksi"
            size="sm"
          />
          <CustomSelect
            label="Tabel sumber"
            value={sourceTable}
            onChange={(value) => {
              setSourceTable(value)
              setDiff(null)
            }}
            options={sourceTables.map((table) => ({ value: table, label: table }))}
            placeholder="Pilih tabel"
            size="sm"
            disabled={sourceTables.length === 0}
          />
        </section>

        <div className="flex items-center justify-center">
          <ArrowRight className="h-5 w-5 text-neutral-400" />
        </div>

        <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
            Target
          </h3>
          <CustomSelect
            label="Koneksi target"
            value={effectiveTargetId}
            onChange={(value) => {
              setTargetConnectionId(value)
              setDiff(null)
            }}
            options={connectionOptions}
            placeholder="Pilih koneksi"
            size="sm"
          />
          <CustomSelect
            label="Tabel target"
            value={targetTable}
            onChange={(value) => {
              setTargetTable(value)
              setDiff(null)
            }}
            options={targetTables.map((table) => ({ value: table, label: table }))}
            placeholder="Pilih tabel"
            size="sm"
            disabled={targetTables.length === 0}
          />
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void runCompare()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <Play className="h-3.5 w-3.5" />
          {loading ? 'Membandingkan...' : 'Bandingkan Skema'}
        </button>
        {diff && diff.ddlPreview.length > 0 && (
          <button
            type="button"
            onClick={() => void copyDdl()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Copy className="h-3.5 w-3.5" />
            Salin DDL
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {connectedConnections.length === 0 && (
        <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          <p>Belum ada koneksi aktif. Hubungkan koneksi terlebih dahulu.</p>
          <Link
            to={ROUTES.CONNECTIONS}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Buka halaman Koneksi
          </Link>
        </div>
      )}

      {diff && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
            {diff.identical ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Skema identik
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                <GitCompareArrows className="h-3.5 w-3.5" /> {changeCount} perbedaan
                kolom
              </span>
            )}
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {diff.source.connectionName}.{diff.source.table} →{' '}
              {diff.target.connectionName}.{diff.target.table}
            </span>
            {!diff.engine.sameEngine && (
              <span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                {diff.engine.source} → {diff.engine.target}
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Kolom ditambah', value: diff.columns.added.length },
              { label: 'Kolom dihapus', value: diff.columns.removed.length },
              { label: 'Kolom berubah', value: diff.columns.changed.length },
              {
                label: 'Indeks berbeda',
                value:
                  diff.indexes.onlyInSource.length + diff.indexes.onlyInTarget.length,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#121212]"
              >
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {item.label}
                </div>
                <div className="text-lg font-semibold text-neutral-950 dark:text-white">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {[
            {
              title: 'Kolom hanya di sumber (perlu ADD COLUMN di target)',
              items: diff.columns.added.map(
                (column) => `${column.name} · ${column.dataType}`,
              ),
            },
            {
              title: 'Kolom hanya di target (kandidat DROP COLUMN)',
              items: diff.columns.removed.map(
                (column) => `${column.name} · ${column.dataType}`,
              ),
            },
            {
              title: 'Kolom berubah',
              items: diff.columns.changed.map(
                (change) =>
                  `${change.column}: ${change.fields
                    .map(
                      (field) =>
                        `${field} ${String(change.before[field] ?? '—')} → ${String(
                          change.after[field] ?? '—',
                        )}`,
                    )
                    .join(', ')}`,
              ),
            },
          ]
            .filter((section) => section.items.length > 0)
            .map((section) => (
              <section
                key={section.title}
                className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]"
              >
                <h3 className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  {section.title}
                </h3>
                <ul className="mt-2 space-y-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                  {section.items.map((item) => (
                    <li
                      key={item}
                      className="rounded-md bg-neutral-50 px-2 py-1 font-mono dark:bg-[#181818]"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ))}

          {diff.ddlPreview.length > 0 && (
            <section className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]">
              <h3 className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                Pratinjau DDL (tidak dieksekusi otomatis)
              </h3>
              <pre className="mt-2 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-neutral-50 p-3 text-[11px] text-neutral-700 dark:bg-[#181818] dark:text-neutral-300">
                {diff.ddlPreview.join('\n')}
              </pre>
            </section>
          )}

          {diff.notes.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
              <h3 className="text-xs font-semibold">Catatan</h3>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {diff.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
