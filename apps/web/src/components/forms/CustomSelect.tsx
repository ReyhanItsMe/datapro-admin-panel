import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, type LucideIcon } from 'lucide-react'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  description?: string
  icon?: LucideIcon
}

interface CustomSelectProps<T extends string = string> {
  value: T
  onChange: (value: T) => void
  options: readonly SelectOption<T>[]
  label?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  size?: 'sm' | 'md'
}

export function CustomSelect<T extends string = string>({
  value,
  onChange,
  options,
  label,
  placeholder = 'Pilih opsi...',
  disabled = false,
  className = '',
  size = 'md',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value),
    ),
  )

  const containerRef = useRef<HTMLDivElement>(null)
  const labelId = useId()

  const selectedOption = options.find((opt) => opt.value === value)
  const SelectedIcon = selectedOption?.icon

  useEffect(() => {
    if (!open) return

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const handleToggle = () => {
    if (disabled) return
    const nextOpen = !open
    if (nextOpen) {
      const idx = options.findIndex((opt) => opt.value === value)
      setHighlightedIndex(idx >= 0 ? idx : 0)
    }
    setOpen(nextOpen)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return

    if (event.key === 'Escape') {
      setOpen(false)
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        const idx = options.findIndex((opt) => opt.value === value)
        setHighlightedIndex(idx >= 0 ? idx : 0)
        setOpen(true)
        return
      }
      setHighlightedIndex((prev) => (prev + 1) % options.length)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        const idx = options.findIndex((opt) => opt.value === value)
        setHighlightedIndex(idx >= 0 ? idx : 0)
        setOpen(true)
        return
      }
      setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length)
      return
    }

    if (event.key === 'Enter' || event.key === ' ') {
      if (open) {
        event.preventDefault()
        const target = options[highlightedIndex]
        if (target) {
          onChange(target.value)
        }
        setOpen(false)
      }
    }
  }

  const buttonPadding = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3 py-2 text-xs'

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label ? (
        <span
          id={labelId}
          className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
        >
          {label}
        </span>
      ) : null}

      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-labelledby={label ? labelId : undefined}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 text-left font-medium text-neutral-900 transition focus:border-neutral-900 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-100 dark:focus:border-neutral-500 dark:focus:bg-[#141414] ${buttonPadding}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {SelectedIcon ? (
            <SelectedIcon className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
          ) : null}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.16 }}
          className="inline-flex shrink-0 text-neutral-400 dark:text-neutral-500"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 left-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg dark:border-neutral-800 dark:bg-[#161616]"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value
              const isHighlighted = index === highlightedIndex
              const OptionIcon = option.icon

              return (
                <li key={option.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => {
                      onChange(option.value)
                      setOpen(false)
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      isSelected
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : isHighlighted
                          ? 'bg-neutral-100 text-neutral-950 dark:bg-[#222222] dark:text-white'
                          : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {OptionIcon ? (
                        <OptionIcon className="h-3.5 w-3.5 shrink-0" />
                      ) : null}
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {option.label}
                        </span>
                        {option.description ? (
                          <span
                            className={`block truncate text-[10px] ${
                              isSelected
                                ? 'text-neutral-300 dark:text-neutral-600'
                                : 'text-neutral-400 dark:text-neutral-500'
                            }`}
                          >
                            {option.description}
                          </span>
                        ) : null}
                      </span>
                    </span>
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : null}
                  </button>
                </li>
              )
            })}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
