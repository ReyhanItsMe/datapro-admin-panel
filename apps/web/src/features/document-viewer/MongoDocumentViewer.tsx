import { useMemo, useState } from 'react'
import {
  Braces,
  Copy,
  Edit3,
  FileJson,
  Filter,
  Plus,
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
  INITIAL_MONGO_DOCUMENTS,
  MOCK_MONGO_COLLECTIONS,
  type MongoDocumentItem,
} from './mockNoSqlData'

const COLLECTION_OPTIONS: SelectOption<string>[] = MOCK_MONGO_COLLECTIONS.map(
  (col) => ({
    value: col.id,
    label: `${col.database}.${col.name}`,
    description: `Avg ${col.avgObjSize} · ${col.indexes.length} index`,
    icon: FileJson,
  }),
)

interface MongoDocumentViewerProps {
  initialCollectionId?: string
}

export function MongoDocumentViewer({
  initialCollectionId = 'events',
}: MongoDocumentViewerProps) {
  const pushToast = useToastStore((state) => state.pushToast)

  const [collectionId, setCollectionId] = useState(initialCollectionId)
  const [documents, setDocuments] = useState<MongoDocumentItem[]>(
    INITIAL_MONGO_DOCUMENTS,
  )
  const [filterText, setFilterText] = useState('')
  const [prettyJson, setPrettyJson] = useState(true)

  const [editorModalOpen, setEditorModalOpen] = useState(false)
  const [editingDocId, setEditingDocId] = useState<string | null>(null)
  const [jsonDraft, setJsonDraft] = useState('')
  const [jsonError, setJsonError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<MongoDocumentItem | null>(
    null,
  )
  const [docContext, setDocContext] = useState<{
    x: number
    y: number
    item: MongoDocumentItem
  } | null>(null)
  const { getItemProps: getDocContextProps } =
    useLongPressContext<MongoDocumentItem>((coords, item) => {
      setDocContext({ x: coords.x, y: coords.y, item })
    })

  const activeCollection = useMemo(
    () =>
      MOCK_MONGO_COLLECTIONS.find((c) => c.id === collectionId) ??
      MOCK_MONGO_COLLECTIONS[0],
    [collectionId],
  )

  const filteredDocs = useMemo(() => {
    const inCollection = documents.filter(
      (doc) => doc.collectionId === collectionId,
    )
    const q = filterText.trim().toLowerCase()
    if (!q) return inCollection
    return inCollection.filter((doc) =>
      JSON.stringify(doc.document).toLowerCase().includes(q),
    )
  }, [collectionId, documents, filterText])

  const openInsertModal = () => {
    const generatedId = `674f${Math.random().toString(16).slice(2, 14).padEnd(20, '0').slice(0, 20)}`
    setEditingDocId(null)
    setJsonError('')
    setJsonDraft(
      JSON.stringify(
        {
          _id: generatedId,
          event: 'manual_insert',
          engine: 'mongodb',
          active: true,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    )
    setEditorModalOpen(true)
  }

  const openEditModal = (item: MongoDocumentItem) => {
    setEditingDocId(item._id)
    setJsonError('')
    setJsonDraft(JSON.stringify(item.document, null, 2))
    setEditorModalOpen(true)
  }

  const handleSaveDocument = (event: React.FormEvent) => {
    event.preventDefault()
    try {
      const parsed = JSON.parse(jsonDraft) as Record<string, unknown>
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setJsonError('Dokumen MongoDB harus berupa JSON object ({ ... }).')
        return
      }

      const docId =
        typeof parsed._id === 'string' && parsed._id.trim()
          ? parsed._id
          : editingDocId ?? `674f${Date.now().toString(16)}`
      const normalized = { ...parsed, _id: docId }

      if (editingDocId) {
        setDocuments((prev) =>
          prev.map((d) =>
            d._id === editingDocId
              ? { ...d, _id: docId, document: normalized }
              : d,
          ),
        )
        pushToast({ title: 'Dokumen MongoDB diperbarui', variant: 'success' })
      } else {
        setDocuments((prev) => [
          {
            _id: docId,
            collectionId,
            document: normalized,
          },
          ...prev,
        ])
        pushToast({ title: 'Dokumen baru ditambahkan', variant: 'success' })
      }
      setEditorModalOpen(false)
    } catch {
      setJsonError('Format JSON tidak valid. Periksa tanda kutip atau koma.')
    }
  }

  const handleCopyJson = async (doc: Record<string, unknown>) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(doc, null, 2))
      pushToast({ title: 'JSON dokumen disalin', variant: 'info' })
    } catch {
      pushToast({ title: 'Gagal menyalin JSON', variant: 'error' })
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 lg:flex-row lg:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <CustomSelect
            value={collectionId}
            onChange={setCollectionId}
            options={COLLECTION_OPTIONS}
            className="sm:w-64"
          />
          <div className="relative flex-1 sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder='Filter JSON (misal: query_execute)...'
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-3 pl-9 font-mono text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrettyJson((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Braces className="h-3.5 w-3.5" />
            {prettyJson ? 'Pretty JSON' : 'Compact JSON'}
          </button>

          <button
            type="button"
            onClick={openInsertModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Insert Document
          </button>
        </div>
      </div>

      {/* Collection Info Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold text-neutral-900 dark:text-white">
            {activeCollection.database}.{activeCollection.name}
          </span>
          <span>·</span>
          <span>{filteredDocs.length} dokumen ditampilkan</span>
          <span>·</span>
          <span>Avg size: {activeCollection.avgObjSize}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="h-3 w-3" />
          <span>Indexes:</span>
          {activeCollection.indexes.map((idx) => (
            <span
              key={idx}
              className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono text-[10px] dark:border-neutral-800"
            >
              {idx}
            </span>
          ))}
        </div>
      </div>

      {/* Document Cards */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400">
          Tidak ada dokumen MongoDB yang sesuai dengan filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredDocs.map((item) => (
            <div
              key={item._id}
              className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]"
            >
              <div
                {...getDocContextProps(item)}
                className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 dark:border-neutral-800 dark:bg-[#161616]"
              >
                <span className="font-mono text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                  ObjectId(&quot;{item._id}&quot;)
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyJson(item.document)}
                    title="Salin JSON"
                    className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    title="Edit Dokumen"
                    className="rounded-md p-1.5 text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    title="Hapus Dokumen"
                    className="rounded-md p-1.5 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                {prettyJson
                  ? JSON.stringify(item.document, null, 2)
                  : JSON.stringify(item.document)}
              </pre>
            </div>
          ))}
        </div>
      )}

      {/* Insert / Edit JSON Modal */}
      <CustomModal
        open={editorModalOpen}
        onClose={() => setEditorModalOpen(false)}
        title={
          editingDocId
            ? `Edit Dokumen (${editingDocId})`
            : `Insert Document ke ${activeCollection.name}`
        }
        description="Masukkan payload JSON yang valid sesuai struktur BSON/JSON."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveDocument} className="space-y-4">
          <div>
            <textarea
              rows={12}
              value={jsonDraft}
              onChange={(e) => {
                setJsonDraft(e.target.value)
                if (jsonError) setJsonError('')
              }}
              spellCheck={false}
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-100 dark:focus:border-white"
            />
            {jsonError ? (
              <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                {jsonError}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setEditorModalOpen(false)}
              className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Simpan Dokumen
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return
          setDocuments((prev) =>
            prev.filter((d) => d._id !== deleteTarget._id),
          )
          pushToast({
            title: `Dokumen ${deleteTarget._id} dihapus`,
            variant: 'info',
          })
          setDeleteTarget(null)
        }}
        title="Hapus Dokumen MongoDB"
        description={`Dokumen dengan _id "${deleteTarget?._id ?? ''}" akan dihapus dari koleksi ${activeCollection.name}.`}
        confirmLabel="Hapus Dokumen"
      />

      <CustomContextMenu
        open={Boolean(docContext)}
        x={docContext?.x ?? 0}
        y={docContext?.y ?? 0}
        title={docContext ? `ObjectId(${docContext.item._id.slice(0, 10)}…)` : undefined}
        items={
          docContext
            ? ([
                {
                  id: 'mongo-edit',
                  label: 'Edit Dokumen JSON',
                  icon: Edit3,
                  onSelect: () => openEditModal(docContext.item),
                },
                {
                  id: 'mongo-copy',
                  label: 'Salin JSON',
                  icon: Copy,
                  onSelect: () => void handleCopyJson(docContext.item.document),
                },
                {
                  id: 'mongo-delete',
                  label: 'Hapus Dokumen',
                  icon: Trash2,
                  danger: true,
                  dividerBefore: true,
                  onSelect: () => setDeleteTarget(docContext.item),
                },
              ] satisfies ContextMenuItem[])
            : []
        }
        onClose={() => setDocContext(null)}
      />
    </div>
  )
}
