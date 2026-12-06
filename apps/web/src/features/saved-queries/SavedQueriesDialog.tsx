import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookMarked,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import { ApiClientError } from '../../services/apiClient'
import { savedQueryService } from '../../services/dataproService'
import { useToastStore } from '../../stores/toastStore'
import type { SavedQueryDto } from '../../types/api'

interface SavedQueriesDialogProps {
  open: boolean
  onClose: () => void
  connectionId?: string
  database?: string
  currentSql: string
  onLoadSql: (sql: string) => void
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message
  if (error instanceof Error) return error.message
  return 'Terjadi kesalahan tidak terduga.'
}

/**
 * Dialog **Saved Queries** (backend `/api/v1/saved-queries`).
 * Mendukung simpan query aktif, muat ke editor, jalankan langsung, dan hapus.
 */
export function SavedQueriesDialog({
  open,
  onClose,
  connectionId,
  database,
  currentSql,
  onLoadSql,
}: SavedQueriesDialogProps) {
  const pushToast = useToastStore((state) => state.pushToast)

  const [items, setItems] = useState<SavedQueryDto[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [tags, setTags] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SavedQueryDto | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await savedQueryService.list(
        connectionId ? { connectionId } : {},
      )
      setItems(list)
    } catch (error) {
      pushToast({
        title: 'Gagal memuat saved queries',
        description: errorMessage(error),
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [connectionId, pushToast])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    savedQueryService
      .list(connectionId ? { connectionId } : {})
      .then((list) => {
        if (!cancelled) setItems(list)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        pushToast({
          title: 'Gagal memuat saved queries',
          description: errorMessage(error),
          variant: 'error',
        })
      })
    return () => {
      cancelled = true
    }
  }, [open, connectionId, pushToast])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return items
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.sqlText.toLowerCase().includes(needle) ||
        item.tags.some((tag) => tag.toLowerCase().includes(needle)),
    )
  }, [items, search])

  const handleSave = async () => {
    if (!name.trim() || !currentSql.trim()) {
      pushToast({
        title: 'Tidak bisa menyimpan',
        description: 'Nama query dan isi SQL wajib diisi.',
        variant: 'error',
      })
      return
    }
    setSaving(true)
    try {
      const created = await savedQueryService.create({
        name: name.trim(),
        sqlText: currentSql,
        connectionId: connectionId || undefined,
        database: database || undefined,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      })
      setItems((current) => [created, ...current])
      setFormOpen(false)
      setName('')
      setTags('')
      pushToast({ title: 'Query tersimpan', description: created.name, variant: 'success' })
    } catch (error) {
      pushToast({
        title: 'Gagal menyimpan query',
        description: errorMessage(error),
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleRun = async (item: SavedQueryDto) => {
    try {
      const result = await savedQueryService.run(item.id, {
        connectionId: connectionId || item.connectionId,
        database: database || item.database,
        limit: 200,
      })
      pushToast({
        title: `Query "${item.name}" dijalankan`,
        description: `${result.rowCount} baris · ${result.durationMs} ms`,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Eksekusi gagal',
        description: errorMessage(error),
        variant: 'error',
      })
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await savedQueryService.remove(target.id)
      setItems((current) => current.filter((item) => item.id !== target.id))
      pushToast({ title: 'Query dihapus', variant: 'success' })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus',
        description: errorMessage(error),
        variant: 'error',
      })
    }
  }

  return (
    <>
      <CustomModal
        open={open}
        onClose={onClose}
        title="Saved Queries"
        description="Simpan query favorit lalu muat kembali kapan saja dari workspace."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, isi SQL, atau tag..."
                className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8 pr-3 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100"
              />
            </div>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="rounded-lg border border-neutral-200 p-2 text-neutral-600 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              title="Muat ulang"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setName('')
                setTags('')
                setFormOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
            >
              <Plus className="h-3.5 w-3.5" />
              Simpan Query Aktif
            </button>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              {loading
                ? 'Memuat query tersimpan...'
                : 'Belum ada query tersimpan untuk koneksi ini.'}
            </div>
          ) : (
            <ul className="max-h-[46vh] space-y-2 overflow-auto pr-1">
              {filtered.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <BookMarked className="h-3.5 w-3.5 text-neutral-500" />
                        <span className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                          {item.name}
                        </span>
                      </div>
                      <pre className="mt-1 max-h-16 overflow-hidden whitespace-pre-wrap break-words text-[11px] text-neutral-500 dark:text-neutral-400">
                        {item.sqlText}
                      </pre>
                      {item.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadSql(item.sqlText)
                          onClose()
                          pushToast({
                            title: 'Dimuat ke editor',
                            description: item.name,
                            variant: 'info',
                          })
                        }}
                        className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white"
                        title="Muat ke editor"
                      >
                        <Save className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRun(item)}
                        className="rounded-md p-1.5 text-emerald-600 transition hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        title="Jalankan sekarang"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="rounded-md p-1.5 text-red-500 transition hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="Hapus query"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CustomModal>

      <CustomModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Simpan Query"
        description="Query aktif di editor akan disimpan apa adanya."
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Nama query
            </label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Laporan harian user aktif"
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Tag (pisahkan dengan koma)
            </label>
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="laporan, harian"
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100"
            />
          </div>
          <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-neutral-50 p-2.5 text-[11px] text-neutral-600 dark:bg-[#181818] dark:text-neutral-300">
            {currentSql.trim() || 'Editor masih kosong.'}
          </pre>
        </div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setFormOpen(false)}
            className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan
          </button>
        </div>
      </CustomModal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={`Hapus "${deleteTarget?.name ?? ''}"?`}
        description="Query tersimpan akan dihapus dari storage lokal. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus Query"
      />
    </>
  )
}
