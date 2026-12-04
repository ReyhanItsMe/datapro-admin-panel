import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useIsDesktop } from '../hooks/useIsDesktop'
import { useSidebarStore } from '../stores/sidebarStore'
import { TopHeader } from '../components/header/TopHeader'
import { DatabaseSidebar } from '../components/sidebar/DatabaseSidebar'
import { FeatureSidebar } from '../components/sidebar/FeatureSidebar'

interface AppShellProps {
  title: string
  children: ReactNode
}

export function AppShell({ title, children }: AppShellProps) {
  const isDesktop = useIsDesktop()
  const leftOpen = useSidebarStore((state) => state.leftOpen)
  const rightOpen = useSidebarStore((state) => state.rightOpen)
  const toggleLeft = useSidebarStore((state) => state.toggleLeft)
  const toggleRight = useSidebarStore((state) => state.toggleRight)
  const setLeftOpen = useSidebarStore((state) => state.setLeftOpen)
  const setRightOpen = useSidebarStore((state) => state.setRightOpen)
  const closeAll = useSidebarStore((state) => state.closeAll)
  const syncViewportDefaults = useSidebarStore(
    (state) => state.syncViewportDefaults,
  )

  useEffect(() => {
    syncViewportDefaults(isDesktop)
  }, [isDesktop, syncViewportDefaults])

  const showMobileBackdrop = !isDesktop && (leftOpen || rightOpen)

  return (
    <div className="relative flex min-h-svh w-full bg-neutral-100 text-neutral-950 transition-colors lg:h-svh lg:overflow-hidden dark:bg-[#0a0a0a] dark:text-neutral-100">
      {/* Backdrop mobile saja agar halaman tidak terdorong/terpengaruh */}
      <AnimatePresence>
        {showMobileBackdrop ? (
          <motion.button
            key="mobile-backdrop"
            type="button"
            aria-label="Tutup navigasi"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeAll}
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden"
          />
        ) : null}
      </AnimatePresence>

      {/* Sidebar Kiri: Database Tree (ala phpMyAdmin) */}
      <DatabaseSidebar
        open={leftOpen}
        isDesktop={isDesktop}
        onClose={() => setLeftOpen(false)}
      />

      {/* Area Konten Tengah: di desktop otomatis tergeser/menyesuaikan lebar */}
      <div className="flex min-w-0 flex-1 flex-col lg:h-svh lg:overflow-y-auto">
        <TopHeader
          title={title}
          leftOpen={leftOpen}
          rightOpen={rightOpen}
          onToggleLeft={() => toggleLeft(isDesktop)}
          onToggleRight={() => toggleRight(isDesktop)}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>

      {/* Sidebar Kanan: Pemilih Fitur / Halaman */}
      <FeatureSidebar
        open={rightOpen}
        isDesktop={isDesktop}
        onClose={() => setRightOpen(false)}
      />
    </div>
  )
}
