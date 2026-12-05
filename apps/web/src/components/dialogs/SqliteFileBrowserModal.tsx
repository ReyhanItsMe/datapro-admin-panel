import { useCallback, useEffect, useState } from 'react'
import {
  ArrowUp,
  Database,
  File,
  FilePlus2,
  Folder,
  RefreshCw,
} from 'lucide-react'
import { ApiClientError } from '../../services/apiClient'
import { fsService } from '../../services/dataproService'
import { useToastStore } from '../../stores/toastStore'
import type { FsBrowseEntryDto, FsBrowseResponseDto } from '../../types/api'
import { CustomSwitch } from '../forms/CustomSwitch'
import { CustomModal } from './CustomModal'

interface SqliteFileBrowserModalProps {
  open: boolean
  onClose: () => void
  onSelectPath: (displayPath: string) => void
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function SqliteFileBrowserModal({
  open,
  onClose,
  onSelectPath,
}: SqliteFileBrowserModalProps) {
  const pushToast = useToastStore((state) => state.pushToast)

  const [listing, setListing] = useState<FsBrowseResponseDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [onlySqliteFiles, setOnlySqliteFiles] = useState(true)

  const [createMode, setCreateMode] = useState(false)
  const [newFileName, setNewFileName] = useState('')
  const [withSampleData, setWithSampleData] = useState(true)
  const [creating, setCreating] = useState(false)

  const loadDir = useCallback(async (dir?: string) => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await fsService.browse(dir)
      setListing(data)
    } catch (error) {
      setErrorMsg(
        error instanceof ApiClientError
          ? error.message
          : 'Gagal membaca direktori server.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    fsService
      .browse()
      .then((data) => {
        if (!cancelled) {
          setListing(data)
          setErrorMsg(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setErrorMsg(
            error instanceof ApiClientError
              ? error.message
              : 'Gagal membaca direktori server.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [open])

  const handleClose = () => {
    setCreateMode(false)
    setNewFileName('')
    onClose()
  }

  const handleEntryClick = (entry: FsBrowseEntryDto) => {
    if (entry.kind === 'dir') {
      void loadDir(entry.path)
      return
    }
    onSelectPath(entry.displayPath)
    handleClose()
  }

  const handleCreateFile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newFileName.trim()) return

    setCreating(true)
    try {
      const created = await fsService.createSqliteFile({
        dir: listing?.currentDir,
        fileName: newFileName.trim(),
        withSampleData,
      })
      pushToast({
        title: 'File SQLite dibuat',
        description: created.displayPath,
        variant: 'success',
      })
      onSelectPath(created.displayPath)
      handleClose()
    } catch (error) {
      pushToast({
        title: 'Gagal membuat file SQLite',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa izin folder tujuan.',
        variant: 'error',
      })
    } finally {
      setCreating(false)
    }
  }

  const visibleEntries = (listing?.entries ?? []).filter((entry) => {
    if (entry.kind === 'dir') return true
    return onlySqliteFiles ? entry.isSqlite : true
  })

  return (
    <CustomModal
      open={open}
      onClose={handleClose}
      title="Pilih File Database SQLite"
      description="Telusuri file .sqlite / .db langsung dari filesystem lokal server."
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3">
        {/* Quick Roots */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(listing?.quickRoots ?? []).map((root) => (
              <button
                key={root.path}
                type="button"
                onClick={() => void loadDir(root.path)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                  listing?.currentDir === root.path
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                {root.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCreateMode((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Buat Baru
          </button>
        </div>

        {/* Create new SQLite file panel */}
        {createMode ? (
          <form
            onSubmit={handleCreateFile}
            className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#161616]"
          >
            <div>
              <label className="mb-1 block text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                Nama File Baru (di folder saat ini)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="misal: sekolah.sqlite"
                  className="flex-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#121212] dark:text-white dark:focus:border-white"
                />
                <button
                  type="submit"
                  disabled={creating || !newFileName.trim()}
                  className="shrink-0 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  {creating ? 'Membuat...' : 'Buat & Pilih'}
                </button>
              </div>
            </div>

            <CustomSwitch
              checked={withSampleData}
              onChange={setWithSampleData}
              label="Isi tabel contoh (users, courses, enrollments)"
              description="Memudahkan testing Explorer & Query Editor secara langsung."
            />
          </form>
        ) : null}

        {/* Current Path Bar */}
        <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 dark:border-neutral-800 dark:bg-[#161616]">
          <button
            type="button"
            disabled={!listing?.parentDir || loading}
            onClick={() => {
              if (listing?.parentDir) void loadDir(listing.parentDir)
            }}
            title="Naik ke folder induk"
            className="rounded p-1 text-neutral-600 transition hover:bg-neutral-200 disabled:opacity-40 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>

          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-neutral-700 dark:text-neutral-300">
            {listing?.currentDir ?? 'Memuat...'}
          </span>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadDir(listing?.currentDir)}
            title="Segarkan isi folder"
            className="rounded p-1 text-neutral-600 transition hover:bg-neutral-200 disabled:opacity-40 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
          </button>
        </div>

        {/* File Filter Switch */}
        <div className="flex items-center justify-between px-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
          <span>{visibleEntries.length} item</span>
          <button
            type="button"
            onClick={() => setOnlySqliteFiles((prev) => !prev)}
            className="font-medium text-neutral-700 underline-offset-4 hover:underline dark:text-neutral-300"
          >
            {onlySqliteFiles
              ? 'Filter: .sqlite / .db saja (tampilkan semua)'
              : 'Filter: semua file (khusus .sqlite / .db)'}
          </button>
        </div>

        {/* Entries List */}
        {errorMsg ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            {errorMsg}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-200/70 dark:border-neutral-800 dark:bg-[#141414] dark:divide-neutral-800/70">
            {visibleEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Tidak ada folder atau file SQLite di direktori ini. Klik{' '}
                <span className="font-semibold">Buat Baru</span> untuk membuat
                database SQLite baru.
              </div>
            ) : (
              visibleEntries.map((entry) => (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => handleEntryClick(entry)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-neutral-100 dark:hover:bg-[#1e1e1e]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {entry.kind === 'dir' ? (
                      <Folder className="h-4 w-4 shrink-0 text-neutral-600 dark:text-neutral-300" />
                    ) : entry.isSqlite ? (
                      <Database className="h-4 w-4 shrink-0 text-neutral-950 dark:text-white" />
                    ) : (
                      <File className="h-4 w-4 shrink-0 text-neutral-400 dark:text-neutral-500" />
                    )}
                    <span
                      className={`truncate text-xs ${
                        entry.kind === 'dir' || entry.isSqlite
                          ? 'font-medium text-neutral-900 dark:text-white'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {entry.name}
                    </span>
                  </div>

                  <span className="shrink-0 font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                    {entry.kind === 'dir'
                      ? 'Folder'
                      : formatSize(entry.sizeBytes)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </CustomModal>
  )
}
