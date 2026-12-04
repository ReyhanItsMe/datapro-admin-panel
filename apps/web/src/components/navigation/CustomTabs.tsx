import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'

export interface CustomTabItem<T extends string = string> {
  id: T
  label: string
  badge?: string | number
  icon?: LucideIcon
}

interface CustomTabsProps<T extends string = string> {
  items: readonly CustomTabItem<T>[]
  activeId: T
  onChange: (id: T) => void
  layoutId: string
  className?: string
}

export function CustomTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  layoutId,
  className = '',
}: CustomTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 rounded-xl border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-[#161616] ${className}`}
    >
      {items.map((item) => {
        const isActive = item.id === activeId
        const Icon = item.icon

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              isActive
                ? 'text-neutral-950 dark:text-white'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            {isActive ? (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-[#252525]"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
              <span>{item.label}</span>
              {item.badge !== undefined ? (
                <span className="rounded border border-neutral-200 px-1.5 py-0.2 text-[10px] dark:border-neutral-700">
                  {item.badge}
                </span>
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
