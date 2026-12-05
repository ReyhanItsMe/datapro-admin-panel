import { useEffect, useState } from 'react'
import {
  KeyRound,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sun,
  UserCircle2,
} from 'lucide-react'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { AppShell } from '../../layouts/AppShell'
import { ApiClientError } from '../../services/apiClient'
import { useAuthStore } from '../../stores/authStore'
import {
  DEFAULT_RUNTIME_SETTINGS,
  useSettingsStore,
} from '../../stores/settingsStore'
import {
  useThemeStore,
  type ThemePreference,
} from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'

const THEME_OPTIONS: SelectOption<ThemePreference>[] = [
  {
    value: 'system',
    label: 'Ikuti Perangkat (Device)',
    description: 'Otomatis mengikuti mode gelap/terang OS',
    icon: Monitor,
  },
  {
    value: 'dark',
    label: 'Mode Gelap',
    description: 'Tampilan monokrom gelap permanen',
    icon: Moon,
  },
  {
    value: 'light',
    label: 'Mode Terang',
    description: 'Tampilan monokrom terang permanen',
    icon: Sun,
  },
]

const TIMEOUT_OPTIONS: SelectOption<string>[] = [
  { value: '15000', label: '15 detik' },
  { value: '30000', label: '30 detik (Default)' },
  { value: '60000', label: '60 detik' },
  { value: '120000', label: '120 detik' },
]

const ROW_LIMIT_OPTIONS: SelectOption<string>[] = [
  { value: '100', label: '100 baris' },
  { value: '500', label: '500 baris (Default)' },
  { value: '1000', label: '1.000 baris' },
  { value: '5000', label: '5.000 baris' },
]

const PAGE_SIZE_OPTIONS: SelectOption<string>[] = [
  { value: '25', label: '25 baris / halaman' },
  { value: '50', label: '50 baris / halaman (Default)' },
  { value: '100', label: '100 baris / halaman' },
  { value: '250', label: '250 baris / halaman' },
]

export function SettingsPage() {
  const settings = useSettingsStore((state) => state.settings)
  const syncSettings = useSettingsStore((state) => state.syncSettings)
  const saveSettings = useSettingsStore((state) => state.saveSettings)
  const resetSettings = useSettingsStore((state) => state.resetSettings)

  const authPolicy = useAuthStore((state) => state.authPolicy)
  const authUsername = useAuthStore((state) => state.user.username)
  const preference = useThemeStore((state) => state.preference)
  const setPreference = useThemeStore((state) => state.setPreference)
  const pushToast = useToastStore((state) => state.pushToast)

  const [displayName, setDisplayName] = useState(settings.displayName)
  const [workspaceTitle, setWorkspaceTitle] = useState(settings.workspaceTitle)
  const [theme, setTheme] = useState<ThemePreference>(preference)
  const [queryTimeoutMs, setQueryTimeoutMs] = useState(
    String(settings.queryTimeoutMs),
  )
  const [maxResultRows, setMaxResultRows] = useState(
    String(settings.maxResultRows),
  )
  const [defaultPageSize, setDefaultPageSize] = useState(
    String(settings.defaultPageSize),
  )
  const [confirmDestructiveSql, setConfirmDestructiveSql] = useState(
    settings.confirmDestructiveSql,
  )
  const [showExecutionMetrics, setShowExecutionMetrics] = useState(
    settings.showExecutionMetrics,
  )
  const [compactMode, setCompactMode] = useState(settings.compactMode)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void syncSettings().then((remote) => {
      setDisplayName(remote.displayName)
      setWorkspaceTitle(remote.workspaceTitle)
      setTheme(remote.theme)
      setQueryTimeoutMs(String(remote.queryTimeoutMs))
      setMaxResultRows(String(remote.maxResultRows))
      setDefaultPageSize(String(remote.defaultPageSize))
      setConfirmDestructiveSql(remote.confirmDestructiveSql)
      setShowExecutionMetrics(remote.showExecutionMetrics)
      setCompactMode(remote.compactMode)
    })
  }, [syncSettings])

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)

    try {
      const saved = await saveSettings({
        displayName,
        workspaceTitle: workspaceTitle.trim() || 'DataPro Workspace',
        theme,
        queryTimeoutMs: Number(queryTimeoutMs),
        maxResultRows: Number(maxResultRows),
        defaultPageSize: Number(defaultPageSize),
        confirmDestructiveSql,
        showExecutionMetrics,
        compactMode,
      })
      pushToast({
        title: 'Pengaturan disimpan',
        description: saved.displayName
          ? `Nama panggilan: ${saved.displayName} · Limit ${saved.maxResultRows} baris`
          : `Workspace "${saved.workspaceTitle}" · Limit ${saved.maxResultRows} baris`,
        variant: 'success',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal menyimpan pengaturan',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Pastikan server backend aktif.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setSaving(true)
    try {
      const saved = await resetSettings()
      setDisplayName(saved.displayName)
      setWorkspaceTitle(saved.workspaceTitle)
      setTheme(saved.theme)
      setQueryTimeoutMs(String(saved.queryTimeoutMs))
      setMaxResultRows(String(saved.maxResultRows))
      setDefaultPageSize(String(saved.defaultPageSize))
      setConfirmDestructiveSql(saved.confirmDestructiveSql)
      setShowExecutionMetrics(saved.showExecutionMetrics)
      setCompactMode(saved.compactMode)
      pushToast({
        title: 'Pengaturan dikembalikan ke default',
        variant: 'info',
      })
    } catch {
      setDisplayName(DEFAULT_RUNTIME_SETTINGS.displayName)
      setWorkspaceTitle(DEFAULT_RUNTIME_SETTINGS.workspaceTitle)
      setTheme(DEFAULT_RUNTIME_SETTINGS.theme)
      setPreference(DEFAULT_RUNTIME_SETTINGS.theme)
      setQueryTimeoutMs(String(DEFAULT_RUNTIME_SETTINGS.queryTimeoutMs))
      setMaxResultRows(String(DEFAULT_RUNTIME_SETTINGS.maxResultRows))
      setDefaultPageSize(String(DEFAULT_RUNTIME_SETTINGS.defaultPageSize))
      setConfirmDestructiveSql(DEFAULT_RUNTIME_SETTINGS.confirmDestructiveSql)
      setShowExecutionMetrics(DEFAULT_RUNTIME_SETTINGS.showExecutionMetrics)
      setCompactMode(DEFAULT_RUNTIME_SETTINGS.compactMode)
      pushToast({
        title: 'Reset lokal diterapkan',
        variant: 'info',
      })
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:placeholder:text-neutral-600 dark:focus:border-white'

  return (
    <AppShell title="Pengaturan">
      <form onSubmit={handleSave} className="space-y-5">
        {/* 1. Identitas & Panggilan Tampilan */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2">
            <UserCircle2 className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Profil & Panggilan Tampilan
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Atur nama panggilan di Dashboard dan sidebar agar tidak selalu
            dipanggil <span className="font-mono">{authUsername}</span>. Bisa
            diubah kapan saja tanpa menyentuh{' '}
            <span className="font-mono">datapro.config.json</span>.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-display-name"
                className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Nama Panggilan (Display Name)
              </label>
              <input
                id="settings-display-name"
                type="text"
                maxLength={64}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Misal: Reyhan, Admin Lab RPL"
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                Kosongkan untuk memakai default server (
                <span className="font-mono">Local Admin ({authUsername})</span>
                ).
              </p>
            </div>

            <div>
              <label
                htmlFor="settings-workspace-title"
                className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Nama Workspace / Instansi
              </label>
              <input
                id="settings-workspace-title"
                type="text"
                maxLength={80}
                value={workspaceTitle}
                onChange={(e) => setWorkspaceTitle(e.target.value)}
                placeholder="DataPro Workspace"
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                Label penanda instansi/ruang kerja lokal pada Dashboard.
              </p>
            </div>
          </div>
        </section>

        {/* 2. Tampilan & Kenyamanan Workspace */}
        <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Tampilan & Kenyamanan Workspace
            </h2>
          </div>

          <div className="max-w-md">
            <CustomSelect
              label="Mode Tema"
              value={theme}
              onChange={(nextTheme) => {
                setTheme(nextTheme)
                setPreference(nextTheme)
              }}
              options={THEME_OPTIONS}
            />
          </div>

          <div className="space-y-3 pt-1">
            <CustomSwitch
              checked={compactMode}
              onChange={setCompactMode}
              label="Mode Tampilan Padat (Compact)"
              description="Mengurangi jarak vertikal pada daftar tabel dan inspektor."
            />
            <CustomSwitch
              checked={showExecutionMetrics}
              onChange={setShowExecutionMetrics}
              label="Tampilkan Metrik Eksekusi Query"
              description="Menampilkan waktu eksekusi (ms) dan jumlah baris hasil secara langsung."
            />
          </div>
        </section>

        {/* 3. Query Editor & Data Browser */}
        <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Query Editor, Data Browser & Keamanan Operasi
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <CustomSelect
              label="Query Execution Timeout"
              value={queryTimeoutMs}
              onChange={setQueryTimeoutMs}
              options={TIMEOUT_OPTIONS}
            />
            <CustomSelect
              label="Maksimum Hasil Query"
              value={maxResultRows}
              onChange={setMaxResultRows}
              options={ROW_LIMIT_OPTIONS}
            />
            <CustomSelect
              label="Baris Default Data Browser"
              value={defaultPageSize}
              onChange={setDefaultPageSize}
              options={PAGE_SIZE_OPTIONS}
            />
          </div>

          <CustomSwitch
            checked={confirmDestructiveSql}
            onChange={setConfirmDestructiveSql}
            label="Konfirmasi Operasi Destruktif"
            description="Tampilkan dialog konfirmasi sebelum DROP, TRUNCATE, atau DELETE."
          />
        </section>

        {/* 4. Status Setup Awal (Read-only dari datapro.config.json) */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Konfigurasi Inti Server (datapro.config.json)
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Secret, username login, password, dan port diatur pada{' '}
            <span className="font-mono">datapro.config.json</span> (atau{' '}
            <span className="font-mono">npm run generate:password</span>) agar
            aman saat update aplikasi.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#171717]">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Server Binding
              </p>
              <p className="mt-1 font-mono text-xs font-semibold text-neutral-900 dark:text-white">
                {settings.serverHost ?? '127.0.0.1'}:
                {settings.serverPort ?? 8080}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#171717]">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Runtime Storage
              </p>
              <p className="mt-1 font-mono text-xs font-semibold text-neutral-900 dark:text-white">
                {settings.storagePath ?? './storage'}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#171717]">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Mode Autentikasi
              </p>
              <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                {authPolicy?.allowNoPassword
                  ? 'Without Password'
                  : authPolicy?.encryptedPassword
                    ? 'Encrypted (scrypt)'
                    : 'Plain Password'}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#171717]">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Blowfish Secret
              </p>
              <p className="mt-1 text-xs font-semibold text-neutral-900 dark:text-white">
                {authPolicy?.blowfishConfigured
                  ? 'Aktif (≥ 64 karakter)'
                  : 'Periksa Config'}
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 py-2.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </AppShell>
  )
}
