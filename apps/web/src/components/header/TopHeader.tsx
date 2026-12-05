import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react'
import { useCommandPaletteStore } from '../../stores/commandPaletteStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'

interface TopHeaderProps {
  title: string
  leftOpen: boolean
  rightOpen: boolean
  onToggleLeft: () => void
  onToggleRight: () => void
}

export function TopHeader({
  title,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
}: TopHeaderProps) {
  const setPaletteOpen = useCommandPaletteStore((state) => state.setOpen)
  const preference = useThemeStore((state) => state.preference)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const cyclePreference = useThemeStore((state) => state.cyclePreference)

  const themeIcon =
    preference === 'system' ? (
      <Monitor className="h-4 w-4" />
    ) : resolvedTheme === 'dark' ? (
      <Moon className="h-4 w-4" />
    ) : (
      <Sun className="h-4 w-4" />
    )

  const themeLabel =
    preference === 'system'
      ? `Device (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`
      : preference === 'dark'
        ? 'Mode Gelap'
        : 'Mode Terang'

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-neutral-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 dark:border-neutral-800 dark:bg-[#111111]/95">
      {/* Kiri: panah kiri/kanan di sebelah kiri nama halaman */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleLeft}
          aria-label={
            leftOpen ? 'Tutup sidebar database' : 'Buka sidebar database'
          }
          title={leftOpen ? 'Tutup sidebar database' : 'Buka sidebar database'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-800 transition hover:bg-neutral-100 active:scale-95 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-100 dark:hover:bg-neutral-800"
        >
          <AnimatePresence mode="wait" initial={false}>
            {leftOpen ? (
              <motion.span
                key="arrow-left"
                initial={{ opacity: 0, x: 4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: 0.14 }}
                className="inline-flex"
              >
                <ArrowLeft className="h-4 w-4" />
              </motion.span>
            ) : (
              <motion.span
                key="arrow-right"
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 4 }}
                transition={{ duration: 0.14 }}
                className="inline-flex"
              >
                <ArrowRight className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>

        <h1 className="truncate text-base font-semibold tracking-tight text-neutral-950 dark:text-white">
          {title}
        </h1>
      </div>

      {/* Kanan: Command Palette (Ctrl+K) + tema + hamburger */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          title="Buka Command Palette (Ctrl+K)"
          aria-label="Buka Command Palette"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-xs text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 sm:px-3 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Cari cepat...</span>
          <kbd className="hidden rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 sm:inline dark:border-neutral-700 dark:bg-[#1e1e1e] dark:text-neutral-400">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={cyclePreference}
          title={`Tema aktif: ${themeLabel}`}
          aria-label={`Tema aktif: ${themeLabel}`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 transition hover:bg-neutral-100 active:scale-95 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          {themeIcon}
        </button>

        <button
          type="button"
          onClick={onToggleRight}
          aria-label={rightOpen ? 'Tutup menu fitur' : 'Buka menu fitur'}
          title={rightOpen ? 'Tutup menu fitur' : 'Buka menu fitur'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-800 transition hover:bg-neutral-100 active:scale-95 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-100 dark:hover:bg-neutral-800"
        >
          <AnimatePresence mode="wait" initial={false}>
            {rightOpen ? (
              <motion.span
                key="menu-close"
                initial={{ opacity: 0, rotate: -45 }}
                animate={{ opacity: 1, rotate: 0 }}
                exit={{ opacity: 0, rotate: 45 }}
                transition={{ duration: 0.14 }}
                className="inline-flex"
              >
                <X className="h-4 w-4" />
              </motion.span>
            ) : (
              <motion.span
                key="menu-open"
                initial={{ opacity: 0, rotate: 45 }}
                animate={{ opacity: 1, rotate: 0 }}
                exit={{ opacity: 0, rotate: -45 }}
                transition={{ duration: 0.14 }}
                className="inline-flex"
              >
                <Menu className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>
    </header>
  )
}
