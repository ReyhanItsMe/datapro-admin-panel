import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'

export interface ContextMenuItem {
  id: string
  label: string
  icon?: LucideIcon
  shortcut?: string
  danger?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

interface CustomContextMenuProps {
  open: boolean
  x: number
  y: number
  title?: string
  items: ContextMenuItem[]
  onClose: () => void
}

export function CustomContextMenu({
  open,
  x,
  y,
  title,
  items,
  onClose,
}: CustomContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }

    const handleScroll = () => onClose()

    window.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleScroll, true)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [open, onClose])

  if (typeof document === 'undefined') return null

  const estimatedWidth = 232
  const estimatedHeight = items.length * 36 + (title ? 34 : 12)
  const clampedX = Math.max(
    8,
    Math.min(x, window.innerWidth - estimatedWidth - 8),
  )
  const clampedY = Math.max(
    8,
    Math.min(y, window.innerHeight - estimatedHeight - 8),
  )

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          ref={menuRef}
          role="menu"
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{ duration: 0.12 }}
          style={{ left: clampedX, top: clampedY }}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-50 max-h-[calc(100vh-16px)] w-58 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl dark:border-neutral-800 dark:bg-[#141414]"
        >
          {title ? (
            <div className="mb-1 truncate border-b border-neutral-200 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              {title}
            </div>
          ) : null}

          <div className="space-y-0.5">
            {items.map((item) => {
              const Icon = item.icon
              return (
                <div key={item.id}>
                  {item.dividerBefore ? (
                    <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      item.onSelect()
                      onClose()
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      item.danger
                        ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
                        : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-200 dark:hover:bg-[#222222] dark:hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.shortcut ? (
                      <span className="shrink-0 font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                        {item.shortcut}
                      </span>
                    ) : null}
                  </button>
                </div>
              )
            })}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
