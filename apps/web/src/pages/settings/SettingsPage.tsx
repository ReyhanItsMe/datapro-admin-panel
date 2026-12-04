import { useState } from 'react'
import { Monitor, Moon, Save, Shield, Sun } from 'lucide-react'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomSwitch } from '../../components/forms/CustomSwitch'
import { AppShell } from '../../layouts/AppShell'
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
  { value: '15', label: '15 detik' },
  { value: '30', label: '30 detik (Default)' },
  { value: '60', label: '60 detik' },
]

const ROW_LIMIT_OPTIONS: SelectOption<string>[] = [
  { value: '100', label: '100 baris' },
  { value: '500', label: '500 baris (Default)' },
  { value: '1000', label: '1.000 baris' },
]

export function SettingsPage() {
  const preference = useThemeStore((state) => state.preference)
  const setPreference = useThemeStore((state) => state.setPreference)
  const pushToast = useToastStore((state) => state.pushToast)

  const [queryTimeout, setQueryTimeout] = useState('30')
  const [maxRows, setMaxRows] = useState('500')
  const [confirmDestructive, setConfirmDestructive] = useState(true)
  const [localhostOnly, setLocalhostOnly] = useState(true)
  const [storagePath, setStoragePath] = useState('./storage')

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    pushToast({
      title: 'Pengaturan disimpan',
      description: `Timeout ${queryTimeout}s · Limit ${maxRows} baris · Bind ${localhostOnly ? '127.0.0.1' : 'Custom'}`,
      variant: 'success',
    })
  }

  return (
    <AppShell title="Pengaturan">
      <form onSubmit={handleSave} className="space-y-5">
        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Tampilan & Tema
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Default mengikuti preferensi perangkat secara otomatis.
          </p>

          <div className="mt-4 max-w-md">
            <CustomSelect
              label="Mode Tema"
              value={preference}
              onChange={setPreference}
              options={THEME_OPTIONS}
            />
          </div>
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Eksekusi Query & Storage
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Batas keamanan eksekusi dan direktori penyimpanan runtime lokal.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <CustomSelect
              label="Query Execution Timeout"
              value={queryTimeout}
              onChange={setQueryTimeout}
              options={TIMEOUT_OPTIONS}
            />
            <CustomSelect
              label="Maksimum Hasil Query"
              value={maxRows}
              onChange={setMaxRows}
              options={ROW_LIMIT_OPTIONS}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Runtime Storage Path
              </label>
              <input
                type="text"
                value={storagePath}
                onChange={(e) => setStoragePath(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
              />
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Keamanan Default (PRD Section 7)
            </h2>
          </div>

          <CustomSwitch
            checked={localhostOnly}
            onChange={setLocalhostOnly}
            label="Binding Lokal 127.0.0.1 Saja"
            description="Akses remote nonaktif secara default demi keamanan."
          />

          <CustomSwitch
            checked={confirmDestructive}
            onChange={setConfirmDestructive}
            label="Konfirmasi Operasi Destruktif"
            description="Tampilkan dialog konfirmasi sebelum DROP, TRUNCATE, atau DELETE."
          />
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan Pengaturan
          </button>
        </div>
      </form>
    </AppShell>
  )
}
