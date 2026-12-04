import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { ROUTES } from '../../router/routes'

export function NotFoundView() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-neutral-100 px-4 text-center text-neutral-950 dark:bg-[#0a0a0a] dark:text-neutral-100">
      <div className="rounded-2xl border border-neutral-200 bg-white px-8 py-10 dark:border-neutral-800 dark:bg-[#121212]">
        <p className="text-xs font-semibold tracking-widest text-neutral-400 uppercase">
          404
        </p>
        <h1 className="mt-2 text-xl font-semibold text-neutral-950 dark:text-white">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-1 mb-6 text-sm text-neutral-500 dark:text-neutral-400">
          Rute yang kamu tuju belum tersedia.
        </p>
        <Link
          to={ROUTES.HOME}
          className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard
        </Link>
      </div>
    </main>
  )
}
