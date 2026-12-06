import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  Archive,
  ArrowLeftRight,
  Blocks,
  Columns2,
  Columns3,
  GitCompareArrows,
  CornerDownLeft,
  Database,
  FolderTree,
  Info,
  Keyboard,
  LayoutGrid,
  LogIn,
  Monitor,
  PanelLeft,
  PanelRight,
  Rows2,
  Search,
  Server,
  Settings,
  Shield,
  Square,
  Table2,
  TableProperties,
  Terminal,
  type LucideIcon,
} from 'lucide-react'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { useIsDesktop } from '../../hooks/useIsDesktop'
import { ROUTES, type AppRoutePath } from '../../router/routes'
import { authService } from '../../services/dataproService'
import { useAuthStore } from '../../stores/authStore'
import { useCommandPaletteStore } from '../../stores/commandPaletteStore'
import { useSidebarStore } from '../../stores/sidebarStore'
import { useSplitViewStore } from '../../stores/splitViewStore'
import { useThemeStore } from '../../stores/themeStore'

interface CommandEntry {
  id: string
  category: 'Halaman' | 'Objek Database' | 'Aksi Cepat'
  title: string
  subtitle: string
  icon: LucideIcon
  shortcut?: string
  keywords: string
  run: () => void
}

export function CommandPalette() {
  const open = useCommandPaletteStore((state) => state.open)
  const setOpen = useCommandPaletteStore((state) => state.setOpen)
  const setShortcutsOpen = useCommandPaletteStore(
    (state) => state.setShortcutsOpen,
  )

  const navigate = useNavigate()
  const isDesktop = useIsDesktop()
  const toggleLeft = useSidebarStore((state) => state.toggleLeft)
  const toggleRight = useSidebarStore((state) => state.toggleRight)
  const connections = useConnectionStore((state) => state.connections)
  const tablesByConnection = useSidebarStore(
    (state) => state.tablesByConnection,
  )
  const selectDatabaseNode = useSidebarStore(
    (state) => state.selectDatabaseNode,
  )
  const splitMode = useSplitViewStore((state) => state.mode)
  const activePane = useSplitViewStore((state) => state.activePane)
  const setSplitMode = useSplitViewStore((state) => state.setMode)
  const setSecondaryRoute = useSplitViewStore(
    (state) => state.setSecondaryRoute,
  )
  const cyclePreference = useThemeStore((state) => state.cyclePreference)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 20)
    return () => window.clearTimeout(timer)
  }, [open])

  const closePalette = () => {
    setOpen(false)
    setQuery('')
    setActiveIndex(0)
  }

  const allCommands = useMemo<CommandEntry[]>(() => {
    const openRoute = (route: AppRoutePath) => {
      if (
        isDesktop &&
        splitMode !== 'single' &&
        activePane === 2 &&
        route !== ROUTES.LOGIN
      ) {
        setSecondaryRoute(route)
      } else {
        void navigate({ to: route })
      }
    }

    const pages: CommandEntry[] = [
      {
        id: 'nav-dashboard',
        category: 'Halaman',
        title: 'Dashboard',
        subtitle: 'Ringkasan metrik, koneksi aktif, & aktivitas terbaru',
        icon: LayoutGrid,
        keywords: 'home overview statistik',
        run: () => openRoute(ROUTES.HOME),
      },
      {
        id: 'nav-connections',
        category: 'Halaman',
        title: 'Connections Manager',
        subtitle: 'Kelola profil koneksi PostgreSQL, MySQL, MariaDB, SQLite',
        icon: Server,
        keywords: 'koneksi server profil',
        run: () => openRoute(ROUTES.CONNECTIONS),
      },
      {
        id: 'nav-explorer',
        category: 'Halaman',
        title: 'Database Explorer',
        subtitle: 'Inspeksi kolom, index, relasi FK, & DDL',
        icon: FolderTree,
        keywords: 'schema metadata ddl',
        run: () => openRoute(ROUTES.EXPLORER),
      },
      {
        id: 'nav-query',
        category: 'Halaman',
        title: 'Query Workspace',
        subtitle: 'Editor SQL multi-tab CodeMirror & hasil query',
        icon: Terminal,
        keywords: 'sql editor console run',
        run: () => openRoute(ROUTES.QUERY_WORKSPACE),
      },
      {
        id: 'nav-data-browser',
        category: 'Halaman',
        title: 'Data Browser',
        subtitle: 'Jelajah record SQL, MongoDB Documents, & Redis Keys',
        icon: TableProperties,
        keywords: 'rows table nosql mongodb redis json',
        run: () => openRoute(ROUTES.DATA_BROWSER),
      },
      {
        id: 'nav-structure',
        category: 'Halaman',
        title: 'Structure Manager',
        subtitle: 'Buat tabel, ubah kolom drag-and-drop, index & FK',
        icon: Columns3,
        keywords: 'alter table schema kolom',
        run: () => openRoute(ROUTES.STRUCTURE),
      },
      {
        id: 'nav-table-editor',
        category: 'Halaman',
        title: 'Table Editor',
        subtitle: 'Tambah/edit/hapus baris & kolom tanpa menulis SQL',
        icon: Table2,
        keywords: 'edit row insert update delete column dml',
        run: () => openRoute(ROUTES.TABLE_EDITOR),
      },
      {
        id: 'nav-schema-diff',
        category: 'Halaman',
        title: 'Schema Diff',
        subtitle: 'Bandingkan struktur tabel antar koneksi + pratinjau DDL',
        icon: GitCompareArrows,
        keywords: 'compare diff alter ddl migration',
        run: () => openRoute(ROUTES.SCHEMA_DIFF),
      },
      {
        id: 'nav-users',
        category: 'Halaman',
        title: 'Users & Permissions',
        subtitle: 'Kelola akun database dan matriks hak akses',
        icon: Shield,
        keywords: 'role grant privileges',
        run: () => openRoute(ROUTES.USERS),
      },
      {
        id: 'nav-import-export',
        category: 'Halaman',
        title: 'Import & Export',
        subtitle: 'Ekspor & impor SQL, CSV, JSON, TSV',
        icon: ArrowLeftRight,
        keywords: 'dump csv json tsv sql',
        run: () => openRoute(ROUTES.IMPORT_EXPORT),
      },
      {
        id: 'nav-backup',
        category: 'Halaman',
        title: 'Backup & Restore',
        subtitle: 'Snapshot database, checksum, & jadwal otomatis',
        icon: Archive,
        keywords: 'snapshot restore checksum',
        run: () => openRoute(ROUTES.BACKUP),
      },
      {
        id: 'nav-monitoring',
        category: 'Halaman',
        title: 'Monitoring',
        subtitle: 'CPU, memori, sesi aktif, & log error',
        icon: Activity,
        keywords: 'metrics logs cpu session',
        run: () => openRoute(ROUTES.MONITORING),
      },
      {
        id: 'nav-plugins',
        category: 'Halaman',
        title: 'Plugins',
        subtitle: 'Ekstensi & permission adapter',
        icon: Blocks,
        keywords: 'addon extension',
        run: () => openRoute(ROUTES.PLUGINS),
      },
      {
        id: 'nav-settings',
        category: 'Halaman',
        title: 'Pengaturan (Settings)',
        subtitle: 'Tema device/dark/light, timeout, & keamanan',
        icon: Settings,
        keywords: 'theme dark light config',
        run: () => openRoute(ROUTES.SETTINGS),
      },
      {
        id: 'nav-about',
        category: 'Halaman',
        title: 'Tentang DataPro',
        subtitle: 'Informasi versi, arsitektur, & kompatibilitas engine',
        icon: Info,
        keywords: 'version community edition',
        run: () => openRoute(ROUTES.ABOUT),
      },
      {
        id: 'nav-logout',
        category: 'Aksi Cepat',
        title: 'Keluar / Kunci Sesi (Logout)',
        subtitle: 'Akhiri sesi admin lokal dan kembali ke halaman login',
        icon: LogIn,
        keywords: 'auth logout lock sign out login',
        run: () => {
          void authService.logout().catch(() => undefined).finally(() => {
            useAuthStore.getState().signOut()
            void navigate({ to: ROUTES.LOGIN })
          })
        },
      },
    ]

    const dbObjects: CommandEntry[] = []
    for (const conn of connections) {
      const tables = tablesByConnection[conn.id] ?? []
      const dbName = conn.database || 'main'
      for (const obj of tables) {
        const nodeId = `${conn.id}::${dbName}::${obj.name}`
        dbObjects.push({
          id: `obj-${nodeId}`,
          category: 'Objek Database',
          title: `${dbName}.${obj.name}`,
          subtitle: `${conn.name} (${conn.engine.toUpperCase()}) · ${obj.type}`,
          icon: obj.type === 'view' ? Database : Table2,
          keywords: `${conn.name} ${conn.engine} ${dbName} ${obj.name} ${obj.type}`,
          run: () => {
            selectDatabaseNode(
              nodeId,
              `${conn.name} / ${dbName} / ${obj.name}`,
              'sql',
              conn.id,
              obj.name,
            )
            openRoute(ROUTES.DATA_BROWSER)
          },
        })
      }
    }

    const actions: CommandEntry[] = [
      ...(isDesktop
        ? [
            {
              id: 'act-split-horizontal',
              category: 'Aksi Cepat' as const,
              title: 'Split Screen: Kiri & Kanan (Horizontal)',
              subtitle: 'Buka 2 halaman berdampingan kiri-kanan',
              icon: Columns2,
              keywords: 'split screen horizontal dua halaman side by side',
              run: () => setSplitMode('horizontal'),
            },
            {
              id: 'act-split-vertical',
              category: 'Aksi Cepat' as const,
              title: 'Split Screen: Atas & Bawah (Vertikal)',
              subtitle: 'Buka 2 halaman bertumpuk atas-bawah',
              icon: Rows2,
              keywords: 'split screen vertical atas bawah tumpuk',
              run: () => setSplitMode('vertical'),
            },
            {
              id: 'act-split-single',
              category: 'Aksi Cepat' as const,
              title: 'Tutup Split Screen (Kembali 1 Layar)',
              subtitle: 'Tampilkan hanya halaman utama secara penuh',
              icon: Square,
              keywords: 'single screen close split',
              run: () => setSplitMode('single'),
            },
          ]
        : []),
      {
        id: 'act-toggle-left',
        category: 'Aksi Cepat',
        title: 'Toggle Sidebar Database (Kiri)',
        subtitle: 'Buka atau tutup tree explorer database',
        icon: PanelLeft,
        shortcut: 'Ctrl+B',
        keywords: 'sidebar left tree',
        run: () => toggleLeft(isDesktop),
      },
      {
        id: 'act-toggle-right',
        category: 'Aksi Cepat',
        title: 'Toggle Sidebar Fitur (Kanan)',
        subtitle: 'Buka atau tutup daftar halaman navigasi',
        icon: PanelRight,
        shortcut: 'Ctrl+\\',
        keywords: 'sidebar right menu',
        run: () => toggleRight(isDesktop),
      },
      {
        id: 'act-cycle-theme',
        category: 'Aksi Cepat',
        title: 'Ganti Tema (Device / Gelap / Terang)',
        subtitle: 'Siklus preferensi tampilan aplikasi',
        icon: Monitor,
        keywords: 'theme dark light system',
        run: () => cyclePreference(),
      },
      {
        id: 'act-shortcuts',
        category: 'Aksi Cepat',
        title: 'Lihat Semua Pintasan Keyboard',
        subtitle: 'Buka daftar keyboard shortcuts DataPro',
        icon: Keyboard,
        shortcut: '?',
        keywords: 'hotkey help cheatsheet',
        run: () => setShortcutsOpen(true),
      },
    ]

    return [...pages, ...dbObjects, ...actions]
  }, [
    activePane,
    cyclePreference,
    isDesktop,
    navigate,
    selectDatabaseNode,
    setSecondaryRoute,
    setShortcutsOpen,
    setSplitMode,
    splitMode,
    toggleLeft,
    toggleRight,
    connections,
    tablesByConnection,
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allCommands.slice(0, 14)
    return allCommands.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    )
  }, [allCommands, query])

  const safeActiveIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1)

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closePalette()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const selected = filtered[safeActiveIndex]
      if (selected) {
        selected.run()
        closePalette()
      }
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="cmd-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={closePalette}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-16 backdrop-blur-[2px] sm:pt-24"
        >
          <motion.div
            key="cmd-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-[#141414]"
          >
            {/* Search bar */}
            <div className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3.5 dark:border-neutral-800">
              <Search className="h-4 w-4 shrink-0 text-neutral-400 dark:text-neutral-500" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                onKeyDown={handleKeyDown}
                placeholder="Cari halaman, tabel, koleksi MongoDB, key Redis, atau aksi..."
                className="w-full bg-transparent text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none dark:text-white dark:placeholder:text-neutral-500"
              />
              <kbd className="shrink-0 rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:border-neutral-700 dark:bg-[#1e1e1e] dark:text-neutral-400">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-96 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  Tidak ada perintah atau objek yang cocok dengan &ldquo;{query}
                  &rdquo;.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {filtered.map((item, idx) => {
                    const Icon = item.icon
                    const isActive = idx === safeActiveIndex
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          item.run()
                          closePalette()
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                          isActive
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                            : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-[#1e1e1e]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                              isActive
                                ? 'border-neutral-700 bg-neutral-800 text-white dark:border-neutral-300 dark:bg-neutral-200 dark:text-neutral-950'
                                : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-[#1c1c1c] dark:text-neutral-300'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">
                              {item.title}
                            </p>
                            <p
                              className={`truncate text-[11px] ${
                                isActive
                                  ? 'text-neutral-300 dark:text-neutral-600'
                                  : 'text-neutral-500 dark:text-neutral-400'
                              }`}
                            >
                              {item.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              isActive
                                ? 'bg-neutral-800 text-neutral-200 dark:bg-neutral-200 dark:text-neutral-800'
                                : 'bg-neutral-100 text-neutral-500 dark:bg-[#222222] dark:text-neutral-400'
                            }`}
                          >
                            {item.category}
                          </span>
                          {item.shortcut ? (
                            <kbd
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                                isActive
                                  ? 'border-neutral-600 text-neutral-200 dark:border-neutral-400 dark:text-neutral-800'
                                  : 'border-neutral-200 text-neutral-400 dark:border-neutral-700'
                              }`}
                            >
                              {item.shortcut}
                            </kbd>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer hint */}
            <div className="flex items-center justify-between border-t border-neutral-200 bg-neutral-50 px-4 py-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:bg-[#101010] dark:text-neutral-400">
              <span>
                ↑↓ navigasi · Enter pilih
                {isDesktop && splitMode !== 'single'
                  ? ` · Target: Panel ${activePane}`
                  : ''}
              </span>
              <span className="inline-flex items-center gap-1">
                <CornerDownLeft className="h-3 w-3" />
                {filtered.length} hasil
              </span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
