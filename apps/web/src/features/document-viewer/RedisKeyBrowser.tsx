import { useMemo, useState } from 'react'
import {
  Clock,
  Copy,
  KeyRound,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import {
  CustomContextMenu,
  type ContextMenuItem,
} from '../../components/navigation/CustomContextMenu'
import { useLongPressContext } from '../../hooks/useLongPressContext'
import { useToastStore } from '../../stores/toastStore'
import {
  INITIAL_REDIS_KEYS,
  type RedisKeyEntry,
  type RedisValueType,
} from './mockNoSqlData'

type RedisTypeFilter = 'ALL' | RedisValueType

const TYPE_FILTER_OPTIONS: SelectOption<RedisTypeFilter>[] = [
  { value: 'ALL', label: 'Semua Tipe' },
  { value: 'STRING', label: 'STRING' },
  { value: 'HASH', label: 'HASH' },
  { value: 'LIST', label: 'LIST' },
  { value: 'ZSET', label: 'ZSET' },
]

const NEW_KEY_TYPE_OPTIONS: SelectOption<RedisValueType>[] = [
  { value: 'STRING', label: 'STRING' },
  { value: 'HASH', label: 'HASH (JSON Object)' },
  { value: 'LIST', label: 'LIST (JSON Array)' },
  { value: 'ZSET', label: 'ZSET (JSON Array)' },
]

export function RedisKeyBrowser() {
  const pushToast = useToastStore((state) => state.pushToast)

  const [keys, setKeys] = useState<RedisKeyEntry[]>(INITIAL_REDIS_KEYS)
  const [searchText, setSearchText] = useState('')
  const [typeFilter, setTypeFilter] = useState<RedisTypeFilter>('ALL')
  const [selectedKeyName, setSelectedKeyName] = useState<string>(
    INITIAL_REDIS_KEYS[0].key,
  )

  const [editDraft, setEditDraft] = useState('')
  const [ttlDraft, setTtlDraft] = useState('')
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [newKeyName, setNewKeyName] = useState('')
  const [newKeyType, setNewKeyType] = useState<RedisValueType>('STRING')
  const [newKeyTtl, setNewKeyTtl] = useState('-1')
  const [newKeyVal, setNewKeyVal] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<RedisKeyEntry | null>(null)
  const [keyContext, setKeyContext] = useState<{
    x: number
    y: number
    entry: RedisKeyEntry
  } | null>(null)
  const { getItemProps: getKeyContextProps } =
    useLongPressContext<RedisKeyEntry>((coords, entry) => {
      setKeyContext({ x: coords.x, y: coords.y, entry })
    })

  const filteredKeys = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return keys.filter((item) => {
      const matchesType = typeFilter === 'ALL' || item.type === typeFilter
      const matchesQuery = !q || item.key.toLowerCase().includes(q)
      return matchesType && matchesQuery
    })
  }, [keys, searchText, typeFilter])

  const selectedEntry = useMemo(
    () =>
      keys.find((item) => item.key === selectedKeyName) ??
      filteredKeys[0] ??
      null,
    [filteredKeys, keys, selectedKeyName],
  )

  const handleSelectKey = (entry: RedisKeyEntry) => {
    setSelectedKeyName(entry.key)
    setEditDraft(
      typeof entry.value === 'string'
        ? entry.value
        : JSON.stringify(entry.value, null, 2),
    )
    setTtlDraft(String(entry.ttlSeconds))
  }

  const effectiveDraft =
    selectedEntry &&
    (editDraft !== '' || selectedKeyName === selectedEntry.key)
      ? editDraft ||
        (typeof selectedEntry.value === 'string'
          ? selectedEntry.value
          : JSON.stringify(selectedEntry.value, null, 2))
      : ''

  const effectiveTtl =
    selectedEntry && ttlDraft !== ''
      ? ttlDraft
      : selectedEntry
        ? String(selectedEntry.ttlSeconds)
        : '-1'

  const handleSaveEntry = () => {
    if (!selectedEntry) return
    const parsedTtl = Number.parseInt(effectiveTtl, 10)
    const finalTtl = Number.isNaN(parsedTtl) ? -1 : parsedTtl

    let parsedValue: RedisKeyEntry['value'] = effectiveDraft
    if (selectedEntry.type !== 'STRING') {
      try {
        parsedValue = JSON.parse(effectiveDraft) as
          | Record<string, string>
          | string[]
      } catch {
        pushToast({
          title: `Format JSON tidak valid untuk tipe ${selectedEntry.type}`,
          variant: 'error',
        })
        return
      }
    }

    setKeys((prev) =>
      prev.map((item) =>
        item.key === selectedEntry.key
          ? {
              ...item,
              ttlSeconds: finalTtl,
              value: parsedValue,
              sizeBytes: new Blob([effectiveDraft]).size,
            }
          : item,
      ),
    )
    pushToast({
      title: `Key "${selectedEntry.key}" diperbarui`,
      variant: 'success',
    })
  }

  const handleCreateKey = (event: React.FormEvent) => {
    event.preventDefault()
    if (!newKeyName.trim()) {
      pushToast({ title: 'Nama key wajib diisi', variant: 'error' })
      return
    }
    if (keys.some((k) => k.key === newKeyName.trim())) {
      pushToast({ title: 'Key sudah ada di db0', variant: 'error' })
      return
    }

    let parsedValue: RedisKeyEntry['value'] = newKeyVal
    if (newKeyType === 'HASH') {
      try {
        parsedValue = JSON.parse(newKeyVal || '{}') as Record<string, string>
      } catch {
        pushToast({ title: 'HASH harus berupa JSON object', variant: 'error' })
        return
      }
    } else if (newKeyType === 'LIST' || newKeyType === 'ZSET') {
      try {
        parsedValue = JSON.parse(newKeyVal || '[]') as string[]
      } catch {
        pushToast({
          title: `${newKeyType} harus berupa JSON array`,
          variant: 'error',
        })
        return
      }
    }

    const ttlNum = Number.parseInt(newKeyTtl, 10)
    const entry: RedisKeyEntry = {
      key: newKeyName.trim(),
      type: newKeyType,
      ttlSeconds: Number.isNaN(ttlNum) ? -1 : ttlNum,
      sizeBytes: new Blob([newKeyVal]).size,
      value: parsedValue,
    }
    setKeys((prev) => [entry, ...prev])
    handleSelectKey(entry)
    setAddModalOpen(false)
    setNewKeyName('')
    setNewKeyVal('')
    pushToast({ title: `Key "${entry.key}" ditambahkan`, variant: 'success' })
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari pola key (misal: session:*)..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-3 pl-9 font-mono text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <CustomSelect
            value={typeFilter}
            onChange={setTypeFilter}
            options={TYPE_FILTER_OPTIONS}
            className="sm:w-44"
          />
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah Key
        </button>
      </div>

      {/* Split Key List & Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Key List */}
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white lg:col-span-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 text-xs font-semibold text-neutral-900 dark:border-neutral-800 dark:text-white">
            <span>Redis db0 Keys</span>
            <span className="font-normal text-neutral-500 dark:text-neutral-400">
              {filteredKeys.length} key
            </span>
          </div>

          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {filteredKeys.length === 0 ? (
              <p className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Tidak ada key yang cocok.
              </p>
            ) : (
              filteredKeys.map((entry) => {
                const isSelected = selectedEntry?.key === entry.key
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => handleSelectKey(entry)}
                    {...getKeyContextProps(entry)}
                    className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition ${
                      isSelected
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'hover:bg-neutral-50 dark:hover:bg-[#181818]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono text-xs font-medium">
                        {entry.key}
                      </span>
                    </div>

                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-neutral-800 text-neutral-200 dark:bg-neutral-200 dark:text-neutral-800'
                          : 'border border-neutral-200 text-neutral-600 dark:border-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {entry.type}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Key Value Inspector */}
        <div className="rounded-xl border border-neutral-200 bg-white p-5 lg:col-span-7 dark:border-neutral-800 dark:bg-[#121212]">
          {selectedEntry ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-neutral-950 px-2 py-0.5 font-mono text-[10px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                      {selectedEntry.type}
                    </span>
                    <h3 className="font-mono text-sm font-semibold text-neutral-950 dark:text-white">
                      {selectedEntry.key}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Ukuran: {selectedEntry.sizeBytes} bytes ·{' '}
                    {selectedEntry.ttlSeconds === -1
                      ? 'Persistent (tanpa TTL)'
                      : `TTL: ${selectedEntry.ttlSeconds}s`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(selectedEntry.key)
                      pushToast({ title: 'Nama key disalin', variant: 'info' })
                    }}
                    className="rounded-lg border border-neutral-200 p-2 text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    title="Salin Key"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedEntry)}
                    className="rounded-lg border border-neutral-200 p-2 text-red-600 transition hover:bg-red-50 dark:border-neutral-800 dark:text-red-400 dark:hover:bg-red-950/40"
                    title="Hapus Key"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    <Clock className="h-3.5 w-3.5" />
                    TTL (detik, -1 = kekal)
                  </label>
                  <input
                    type="number"
                    value={effectiveTtl}
                    onChange={(e) => setTtlDraft(e.target.value)}
                    className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Value ({selectedEntry.type})
                </label>
                <textarea
                  rows={10}
                  value={effectiveDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  spellCheck={false}
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-100 dark:focus:border-white"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveEntry}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan Perubahan Key
                </button>
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Pilih key di panel kiri untuk melihat isi dan TTL.
            </p>
          )}
        </div>
      </div>

      {/* Add Key Modal */}
      <CustomModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Tambah Key Redis Baru"
        description="Simulasikan operasi SET / HSET / RPUSH pada Redis db0."
      >
        <form onSubmit={handleCreateKey} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Key
            </label>
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="misal: cache:users:count"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Tipe Key
              </label>
              <CustomSelect
                value={newKeyType}
                onChange={setNewKeyType}
                options={NEW_KEY_TYPE_OPTIONS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                TTL (detik)
              </label>
              <input
                type="number"
                value={newKeyTtl}
                onChange={(e) => setNewKeyTtl(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Value
            </label>
            <textarea
              rows={5}
              value={newKeyVal}
              onChange={(e) => setNewKeyVal(e.target.value)}
              placeholder={
                newKeyType === 'STRING'
                  ? 'Nilai string...'
                  : newKeyType === 'HASH'
                    ? '{"field": "value"}'
                    : '["item1", "item2"]'
              }
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Simpan Key
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return
          setKeys((prev) => prev.filter((k) => k.key !== deleteTarget.key))
          pushToast({
            title: `Key "${deleteTarget.key}" dihapus`,
            variant: 'info',
          })
          setDeleteTarget(null)
        }}
        title="Hapus Redis Key"
        description={`Key "${deleteTarget?.key ?? ''}" akan dihapus dari Redis db0 (DEL).`}
        confirmLabel="Hapus Key"
      />

      <CustomContextMenu
        open={Boolean(keyContext)}
        x={keyContext?.x ?? 0}
        y={keyContext?.y ?? 0}
        title={keyContext?.entry.key}
        items={
          keyContext
            ? ([
                {
                  id: 'redis-inspect',
                  label: 'Buka Inspector Key',
                  icon: KeyRound,
                  onSelect: () => handleSelectKey(keyContext.entry),
                },
                {
                  id: 'redis-copy',
                  label: 'Salin Nama Key',
                  icon: Copy,
                  onSelect: () => {
                    void navigator.clipboard.writeText(keyContext.entry.key)
                    pushToast({ title: 'Nama key disalin', variant: 'info' })
                  },
                },
                {
                  id: 'redis-delete',
                  label: 'Hapus Key (DEL)',
                  icon: Trash2,
                  danger: true,
                  dividerBefore: true,
                  onSelect: () => setDeleteTarget(keyContext.entry),
                },
              ] satisfies ContextMenuItem[])
            : []
        }
        onClose={() => setKeyContext(null)}
      />
    </div>
  )
}
