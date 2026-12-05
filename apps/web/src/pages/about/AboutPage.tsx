import { Link } from '@tanstack/react-router'
import { Database, Layers, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '../../components/common/BrandLogo'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'

const DB_SUPPORT = [
  { tier: 'P0 (MVP)', engines: 'MySQL, MariaDB, PostgreSQL, SQLite' },
  { tier: 'P1 (NoSQL)', engines: 'MongoDB, Redis' },
  { tier: 'P2 (Future)', engines: 'Elasticsearch, CouchDB, Oracle, Plugin' },
]

export function AboutPage() {
  return (
    <AppShell title="Tentang DataPro">
      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-col items-start gap-5 border-b border-neutral-200 pb-6 sm:flex-row sm:items-center dark:border-neutral-800">
          <BrandLogo variant="stacked" className="h-24 w-24 shrink-0 p-1" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
                DataPro Admin Panel
              </h2>
              <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-xs font-medium dark:border-neutral-800 dark:bg-[#181818]">
                v0.21.1
              </span>
              <span className="rounded-md bg-neutral-950 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-white dark:text-neutral-950">
                Community Edition
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Platform administrasi database universal berbasis browser dengan
              arsitektur Modular Monolith dan prinsip local-first — dibangun
              sebagai alternatif satu pintu untuk phpMyAdmin, pgAdmin, MongoDB
              Compass, dan Redis Insight.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-950 dark:text-white">
              <Layers className="h-4 w-4" />
              Arsitektur
            </div>
            <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">
              5 Layer: Presentation (React 19) → API Server (Fastify 5) → Core
              Engine → Database Adapters → External DBs.
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-950 dark:text-white">
              <Database className="h-4 w-4" />
              Kompatibilitas DB
            </div>
            <ul className="mt-2 space-y-1 text-xs text-neutral-600 dark:text-neutral-300">
              {DB_SUPPORT.map((item) => (
                <li key={item.tier}>
                  <span className="font-semibold">{item.tier}:</span>{' '}
                  {item.engines}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-950 dark:text-white">
              <ShieldCheck className="h-4 w-4" />
              Kebijakan Distribusi
            </div>
            <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">
              Gratis sepenuhnya tanpa fitur inti yang dikunci. Mendukung Windows,
              Linux, macOS, dan Android melalui Termux.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            to={ROUTES.HOME}
            className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Ke Dashboard
          </Link>
          <Link
            to={ROUTES.CONNECTIONS}
            className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            Kelola Koneksi
          </Link>
        </div>
      </section>
    </AppShell>
  )
}
