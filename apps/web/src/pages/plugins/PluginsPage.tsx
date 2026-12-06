import { useEffect, useRef, useState } from 'react'
import {
  Blocks,
  Music2,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { SandboxedPluginHost } from '../../components/plugins/SandboxedPluginHost'
import { AppShell } from '../../layouts/AppShell'
import { ApiClientError } from '../../services/apiClient'
import { useMusicPlayerStore } from '../../stores/musicPlayerStore'
import { usePluginStore } from '../../stores/pluginStore'
import { useToastStore } from '../../stores/toastStore'
import type { PluginManifestDto } from '../../types/api'

export function PluginsPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const fileRef = useRef<HTMLInputElement>(null)
  const plugins = usePluginStore((state) => state.plugins)
  const loading = usePluginStore((state) => state.loading)
  const loadPlugins = usePluginStore((state) => state.loadPlugins)
  const trustPlugin = usePluginStore((state) => state.trustPlugin)
  const togglePlugin = usePluginStore((state) => state.togglePlugin)
  const registerPlugin = usePluginStore((state) => state.registerPlugin)
  const removePlugin = usePluginStore((state) => state.removePlugin)
  const setMusicPlayerOpen = useMusicPlayerStore((state) => state.setOpen)

  const [addOpen, setAddOpen] = useState(false)
  const [pluginId, setPluginId] = useState('')
  const [pluginName, setPluginName] = useState('')
  const [pluginVersion, setPluginVersion] = useState('1.0.0')
  const [pluginDesc, setPluginDesc] = useState('')
  const [pluginPerms, setPluginPerms] = useState('metadata:read')
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<PluginManifestDto | null>(
    null,
  )
  const [trustTarget, setTrustTarget] = useState<PluginManifestDto | null>(null)
  const [trusting, setTrusting] = useState(false)
  const [uiTarget, setUiTarget] = useState<PluginManifestDto | null>(null)

  useEffect(() => {
    void loadPlugins(true)
  }, [loadPlugins])

  const handleToggle = async (plugin: PluginManifestDto, enabled: boolean) => {
    const hasCode = Boolean(plugin.entry?.server || plugin.entry?.client)
    if (enabled && hasCode && !plugin.trusted) {
      setTrustTarget(plugin)
      return
    }

    try {
      const updated = await togglePlugin(plugin.id, enabled)
      pushToast({
        title: `${updated.name} ${enabled ? 'diaktifkan' : 'dinonaktifkan'}`,
        variant: 'info',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal mengubah status plugin',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    }
  }

  const handleConfirmTrust = async () => {
    if (!trustTarget) return
    setTrusting(true)
    try {
      const updated = await trustPlugin(trustTarget.id)
      pushToast({
        title: `Plugin "${updated.name}" di-trust & diaktifkan`,
        description: updated.security?.codeHash
          ? `Hash SHA-256: ${updated.security.codeHash.slice(0, 12)}`
          : undefined,
        variant: 'success',
      })
      setTrustTarget(null)
    } catch (error) {
      pushToast({
        title: 'Plugin ditolak oleh Security Scanner',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Kode plugin mengandung pola berisiko.',
        variant: 'error',
      })
    } finally {
      setTrusting(false)
    }
  }

  const handleRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const created = await registerPlugin({
        id: pluginId,
        name: pluginName,
        version: pluginVersion,
        description: pluginDesc,
        permissions: pluginPerms
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      })
      pushToast({
        title: `Plugin "${created.name}" terdaftar`,
        variant: 'success',
      })
      setPluginId('')
      setPluginName('')
      setPluginDesc('')
      setAddOpen(false)
    } catch (error) {
      pushToast({
        title: 'Gagal mendaftarkan plugin',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa manifest plugin.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await removePlugin(deleteTarget.id)
      pushToast({ title: `Plugin "${deleteTarget.name}" dihapus`, variant: 'info' })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus plugin',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    } finally {
      setDeleteTarget(null)
    }
  }

  const handleImportManifest = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '{}')) as {
          id?: string
          name?: string
          version?: string
          description?: string
          permissions?: string[]
        }
        if (!parsed.id || !parsed.name || !parsed.version) {
          throw new Error('Manifest JSON harus memiliki id, name, dan version.')
        }
        const created = await registerPlugin({
          id: parsed.id,
          name: parsed.name,
          version: parsed.version,
          description: parsed.description ?? '',
          permissions: Array.isArray(parsed.permissions)
            ? parsed.permissions
            : [],
        })
        pushToast({
          title: `Plugin "${created.name}" diimpor`,
          variant: 'success',
        })
      } catch (err) {
        pushToast({
          title: 'Gagal mengimpor manifest JSON',
          description:
            err instanceof Error ? err.message : 'Format JSON tidak valid.',
          variant: 'error',
        })
      }
    }
    reader.readAsText(file)
  }

  return (
    <AppShell title="Plugins">
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#181818] dark:text-white">
            <Blocks className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              Plugin Registry & Sandbox Loader
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Ekstensi `.ts`/`.js` per folder di `plugins/official/&lt;id&gt;/`
              & `plugins/community/&lt;id&gt;/` dengan Security Scanner &
              Worker/VM + iframe sandbox ({plugins.filter((p) => p.enabled).length}{' '}
              aktif / {plugins.length} total).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => handleImportManifest(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Impor JSON
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Daftarkan Plugin
          </button>
        </div>
      </section>

      {loading && plugins.length === 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-10 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212]">
          Memuat daftar plugin...
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {plugins.map((plugin) => {
            const hasCode = Boolean(plugin.entry?.server || plugin.entry?.client)
            const blocked = Boolean(plugin.security && !plugin.security.safe)
            const needsTrust = Boolean(hasCode && !plugin.trusted && !blocked)

            return (
              <div
                key={plugin.id}
                className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                          {plugin.name}
                        </h3>
                        <span className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono text-[10px] dark:border-neutral-800">
                          v{plugin.version}
                        </span>
                        <span className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] uppercase dark:border-neutral-800">
                          {plugin.source}
                        </span>
                        {blocked ? (
                          <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                            <ShieldAlert className="h-3 w-3" />
                            Diblokir Scanner
                          </span>
                        ) : plugin.integrityMismatch ? (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                            <ShieldAlert className="h-3 w-3" />
                            File Berubah
                          </span>
                        ) : needsTrust ? (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                            <ShieldAlert className="h-3 w-3" />
                            Perlu Trust
                          </span>
                        ) : hasCode && plugin.trusted ? (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            Sandboxed
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400">
                        {plugin.description}
                      </p>
                    </div>

                    {plugin.source === 'custom' ? (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(plugin)}
                        aria-label={`Hapus ${plugin.name}`}
                        className="rounded p-1.5 text-neutral-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  {plugin.pluginDir ? (
                    <p className="mt-2 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                      Folder Plugin: <code>{plugin.pluginDir}/</code>
                    </p>
                  ) : null}

                  {plugin.entry?.server || plugin.entry?.client ? (
                    <p className="mt-1 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                      Entry:{' '}
                      {[
                        plugin.entry.server
                          ? `server=${plugin.entry.server}`
                          : null,
                        plugin.entry.client
                          ? `client=${plugin.entry.client}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  ) : null}

                  {plugin.tracksDir ? (
                    <p className="mt-1 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                      Folder MP3: <code>{plugin.tracksDir}/</code>
                    </p>
                  ) : null}

                  {blocked && plugin.security ? (
                    <div className="mt-2.5 rounded-lg border border-red-200 bg-red-50/80 p-2.5 text-[11px] text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">
                      <p className="font-semibold">
                        Eksekusi diblokir ({plugin.security.criticalIssues.length}{' '}
                        temuan kritis):
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {plugin.security.criticalIssues.slice(0, 3).map((issue) => (
                          <li key={issue}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {plugin.permissions.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {plugin.permissions.map((perm) => (
                        <span
                          key={perm}
                          className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-[10px] text-neutral-700 dark:bg-[#1b1b1b] dark:text-neutral-300"
                        >
                          {perm}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <CustomSwitch
                    checked={plugin.enabled}
                    disabled={blocked}
                    onChange={(enabled) => void handleToggle(plugin, enabled)}
                    label={
                      blocked
                        ? 'Diblokir'
                        : plugin.enabled
                          ? 'Aktif'
                          : 'Nonaktif'
                    }
                  />

                  <div className="flex items-center gap-2">
                    {needsTrust ? (
                      <button
                        type="button"
                        onClick={() => setTrustTarget(plugin)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Audit & Trust
                      </button>
                    ) : null}

                    {plugin.entry?.client && plugin.enabled && plugin.trusted ? (
                      <button
                        type="button"
                        onClick={() => setUiTarget(plugin)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Buka UI
                      </button>
                    ) : null}

                    {plugin.widget === 'floating-music-player' && plugin.enabled ? (
                      <button
                        type="button"
                        onClick={() => setMusicPlayerOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
                      >
                        <Music2 className="h-3.5 w-3.5" />
                        Buka Player
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {/* Trust & Security Audit Modal */}
      <CustomModal
        open={Boolean(trustTarget)}
        onClose={() => setTrustTarget(null)}
        title="Audit Keamanan & Persetujuan Plugin"
        description={
          trustTarget
            ? `Tinjau izin serta hash integritas sebelum menjalankan kode ${trustTarget.name}`
            : ''
        }
      >
        {trustTarget ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#171717]">
              <p className="font-semibold text-neutral-950 dark:text-white">
                {trustTarget.name} (v{trustTarget.version})
              </p>
              <p className="mt-1 font-mono text-[11px] text-neutral-500">
                Folder: {trustTarget.pluginDir}/
              </p>
              {trustTarget.security?.codeHash ? (
                <p className="mt-1 break-all font-mono text-[10px] text-neutral-500">
                  SHA-256: {trustTarget.security.codeHash}
                </p>
              ) : null}
            </div>

            {trustTarget.security?.scannedFiles.length ? (
              <div>
                <p className="mb-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                  File Kode Dipindai ({trustTarget.security.scannedFiles.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {trustTarget.security.scannedFiles.map((f) => (
                    <span
                      key={f}
                      className="rounded border border-neutral-200 px-2 py-0.5 font-mono text-[11px] dark:border-neutral-800"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                Izin yang Diminta
              </p>
              <div className="flex flex-wrap gap-1.5">
                {trustTarget.permissions.length > 0 ? (
                  trustTarget.permissions.map((p) => (
                    <span
                      key={p}
                      className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-[11px] dark:bg-[#1b1b1b]"
                    >
                      {p}
                    </span>
                  ))
                ) : (
                  <span className="text-neutral-500">Tidak ada izin khusus</span>
                )}
              </div>
            </div>

            {trustTarget.security?.warnings.length ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                <p className="font-semibold">Peringatan Scanner:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {trustTarget.security.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  Lulus static security scanner. Kode backend berjalan di Worker
                  + VM sandbox tanpa akses filesystem/process, dan UI berjalan di
                  iframe sandbox terisolasi.
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setTrustTarget(null)}
                className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={trusting}
                onClick={() => void handleConfirmTrust()}
                className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                {trusting ? 'Memverifikasi...' : 'Trust & Aktifkan'}
              </button>
            </div>
          </div>
        ) : null}
      </CustomModal>

      {/* Sandboxed Client Plugin UI Modal */}
      <CustomModal
        open={Boolean(uiTarget)}
        onClose={() => setUiTarget(null)}
        title={uiTarget ? uiTarget.name : 'Plugin UI'}
        description={
          uiTarget
            ? `v${uiTarget.version} · ${uiTarget.pluginDir ?? ''}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {uiTarget ? <SandboxedPluginHost plugin={uiTarget} /> : null}
      </CustomModal>

      <CustomModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Daftarkan Plugin Kustom"
        description="Manifest disimpan ke storage/plugins.json"
      >
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Plugin ID
              </label>
              <input
                type="text"
                required
                value={pluginId}
                onChange={(e) => setPluginId(e.target.value)}
                placeholder="custom-csv-sync"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Versi
              </label>
              <input
                type="text"
                required
                value={pluginVersion}
                onChange={(e) => setPluginVersion(e.target.value)}
                placeholder="1.0.0"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Plugin
            </label>
            <input
              type="text"
              required
              value={pluginName}
              onChange={(e) => setPluginName(e.target.value)}
              placeholder="Custom CSV Sync"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Deskripsi
            </label>
            <textarea
              rows={2}
              required
              value={pluginDesc}
              onChange={(e) => setPluginDesc(e.target.value)}
              placeholder="Penjelasan fungsi plugin..."
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Permissions (pisahkan dengan koma)
            </label>
            <input
              type="text"
              value={pluginPerms}
              onChange={(e) => setPluginPerms(e.target.value)}
              placeholder="metadata:read, query:execute"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {saving ? 'Menyimpan...' : 'Simpan Plugin'}
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Hapus Plugin Kustom?"
        description={
          deleteTarget
            ? `Plugin "${deleteTarget.name}" akan dihapus dari registry.`
            : ''
        }
        confirmLabel="Hapus"
        destructive
      />
    </AppShell>
  )
}
