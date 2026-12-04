import { useState } from 'react'
import { Blocks, CheckCircle2, ShieldAlert } from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { AppShell } from '../../layouts/AppShell'
import { useToastStore } from '../../stores/toastStore'

interface PluginItem {
  id: string
  name: string
  version: string
  author: string
  description: string
  compatibleWith: string
  permissions: string[]
  installed: boolean
  enabled: boolean
}

const INITIAL_PLUGINS: PluginItem[] = [
  {
    id: 'plugin-erd',
    name: 'ERD Schema Visualizer',
    version: '1.0.0',
    author: 'DataPro Official',
    description:
      'Visualisasi relasi antar tabel dan foreign key secara interaktif.',
    compatibleWith: 'Core >=0.1.0',
    permissions: ['metadata:read'],
    installed: true,
    enabled: true,
  },
  {
    id: 'plugin-formatter',
    name: 'SQL Beautifier Pro',
    version: '1.2.1',
    author: 'DataPro Official',
    description: 'Aturan formatting SQL lanjutan untuk multi-dialek.',
    compatibleWith: 'Core >=0.1.0',
    permissions: ['editor:transform'],
    installed: true,
    enabled: false,
  },
  {
    id: 'plugin-mongo-inspector',
    name: 'MongoDB Document Inspector',
    version: '0.9.0',
    author: 'Community',
    description:
      'Ekstensi adapter dan inspector BSON untuk persiapan integrasi P1.',
    compatibleWith: 'Core >=0.5.0',
    permissions: ['adapter:register', 'query:execute'],
    installed: false,
    enabled: false,
  },
]

const PLUGIN_TABS = [
  { id: 'installed', label: 'Terpasang' },
  { id: 'marketplace', label: 'Direktori Plugin' },
] as const

export function PluginsPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const [tab, setTab] = useState<'installed' | 'marketplace'>('installed')
  const [plugins, setPlugins] = useState<PluginItem[]>(INITIAL_PLUGINS)
  const [approveInstallTarget, setApproveInstallTarget] =
    useState<PluginItem | null>(null)

  const visiblePlugins = plugins.filter((p) =>
    tab === 'installed' ? p.installed : !p.installed,
  )

  const handleToggleEnabled = (pluginId: string, nextVal: boolean) => {
    setPlugins((prev) =>
      prev.map((p) => (p.id === pluginId ? { ...p, enabled: nextVal } : p)),
    )
    pushToast({
      title: `Plugin ${nextVal ? 'diaktifkan' : 'dinonaktifkan'}`,
      variant: 'info',
    })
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
              Plugin System
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Instalasi plugin memerlukan persetujuan izin eksplisit (PRD Section
              17).
            </p>
          </div>
        </div>

        <CustomTabs
          layoutId="plugin-tabs"
          items={PLUGIN_TABS}
          activeId={tab}
          onChange={setTab}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visiblePlugins.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400">
            Semua plugin pada kategori ini sudah terpasang.
          </div>
        ) : (
          visiblePlugins.map((plugin) => (
            <div
              key={plugin.id}
              className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                        {plugin.name}
                      </h3>
                      <span className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono text-[10px] dark:border-neutral-800">
                        v{plugin.version}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {plugin.author} · {plugin.compatibleWith}
                    </p>
                  </div>

                  {plugin.installed ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Installed
                    </span>
                  ) : null}
                </div>

                <p className="mt-3 text-xs text-neutral-600 dark:text-neutral-300">
                  {plugin.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {plugin.permissions.map((perm) => (
                    <span
                      key={perm}
                      className="inline-flex items-center gap-1 rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[10px] text-neutral-600 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-400"
                    >
                      <ShieldAlert className="h-2.5 w-2.5" />
                      {perm}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
                {plugin.installed ? (
                  <CustomSwitch
                    checked={plugin.enabled}
                    onChange={(next) => handleToggleEnabled(plugin.id, next)}
                    label={plugin.enabled ? 'Plugin Aktif' : 'Plugin Nonaktif'}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setApproveInstallTarget(plugin)}
                    className="w-full rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    Pasang Plugin
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </section>

      <ConfirmDialog
        open={Boolean(approveInstallTarget)}
        onClose={() => setApproveInstallTarget(null)}
        destructive={false}
        onConfirm={() => {
          if (approveInstallTarget) {
            setPlugins((prev) =>
              prev.map((p) =>
                p.id === approveInstallTarget.id
                  ? { ...p, installed: true, enabled: true }
                  : p,
              ),
            )
            setTab('installed')
            pushToast({
              title: `Plugin "${approveInstallTarget.name}" dipasang`,
              variant: 'success',
            })
          }
        }}
        title="Persetujuan Izin Plugin"
        description={`Plugin "${approveInstallTarget?.name ?? ''}" meminta izin: ${approveInstallTarget?.permissions.join(', ') ?? ''}. Setujui pemasangan?`}
        confirmLabel="Setujui & Pasang"
      />
    </AppShell>
  )
}
