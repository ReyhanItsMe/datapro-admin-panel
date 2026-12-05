import { Suspense, useEffect } from 'react'
import { Outlet } from '@tanstack/react-router'
import { KeyboardShortcutsModal } from '../components/dialogs/KeyboardShortcutsModal'
import { CommandPalette } from '../components/navigation/CommandPalette'
import { FloatingMusicPlayer } from '../components/plugins/FloatingMusicPlayer'
import { useIsDesktop } from '../hooks/useIsDesktop'
import { useCommandPaletteStore } from '../stores/commandPaletteStore'
import { useSidebarStore } from '../stores/sidebarStore'

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (target.isContentEditable) return true
  if (target.closest('.cm-editor')) return true
  return false
}

export function RootLayout() {
  const isDesktop = useIsDesktop()
  const toggleCommandPalette = useCommandPaletteStore(
    (state) => state.toggleOpen,
  )
  const shortcutsOpen = useCommandPaletteStore((state) => state.shortcutsOpen)
  const setShortcutsOpen = useCommandPaletteStore(
    (state) => state.setShortcutsOpen,
  )
  const toggleLeft = useSidebarStore((state) => state.toggleLeft)
  const toggleRight = useSidebarStore((state) => state.toggleRight)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey

      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        toggleCommandPalette()
        return
      }

      if (mod && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        toggleLeft(isDesktop)
        return
      }

      if (mod && event.key === '\\') {
        event.preventDefault()
        toggleRight(isDesktop)
        return
      }

      if (
        !mod &&
        !event.altKey &&
        event.key === '?' &&
        !isEditableElement(event.target)
      ) {
        event.preventDefault()
        setShortcutsOpen(true)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isDesktop,
    setShortcutsOpen,
    toggleCommandPalette,
    toggleLeft,
    toggleRight,
  ])

  return (
    <>
      <Suspense
        fallback={
          <div className="flex min-h-svh items-center justify-center bg-neutral-100 text-xs text-neutral-500 dark:bg-[#0a0a0a] dark:text-neutral-400">
            Memuat halaman DataPro...
          </div>
        }
      >
        <Outlet />
      </Suspense>
      <CommandPalette />
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      <FloatingMusicPlayer />
    </>
  )
}
