import { Link } from '@tanstack/react-router'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { useSidebarStore } from '../../stores/sidebarStore'

interface SimplePageViewProps {
  title: string
  routePath: string
  description: string
  icon: LucideIcon
  plannedItems: string[]
}

export function SimplePageView({
  title,
  routePath,
  description,
  icon: Icon,
  plannedItems,
}: SimplePageViewProps) {
  const selectedNodeLabel = useSidebarStore((state) => state.selectedNodeLabel)

  return (
    <AppShell title={title}>
      <div className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center dark:border-neutral-800">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#181818] dark:text-white">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-neutral-950 dark:text-white">
                  Ini adalah halaman {title}
                </h2>
                <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[11px] text-neutral-600 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
                  {routePath}
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                {description}
              </p>
            </div>
          </div>

          <Link
            to={ROUTES.HOME}
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Dashboard
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#161616]">
            <p className="text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Ruang Lingkup Halaman
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300">
              {plannedItems.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-900 dark:bg-white" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#161616]">
            <p className="text-xs font-semibold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Konteks Explorer Aktif
            </p>
            <p className="mt-2.5 font-mono text-xs text-neutral-800 dark:text-neutral-200">
              {selectedNodeLabel}
            </p>
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              Gunakan sidebar kiri untuk memilih database/tabel dan sidebar kanan
              untuk berpindah antar halaman.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
