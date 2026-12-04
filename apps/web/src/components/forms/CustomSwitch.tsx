import { motion } from 'motion/react'

interface CustomSwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  description?: string
  disabled?: boolean
}

export function CustomSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: CustomSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-left transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:bg-[#181818] dark:hover:bg-[#1e1e1e]"
    >
      <span className="min-w-0">
        {label ? (
          <span className="block text-xs font-medium text-neutral-900 dark:text-neutral-100">
            {label}
          </span>
        ) : null}
        {description ? (
          <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
            {description}
          </span>
        ) : null}
      </span>

      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
          checked
            ? 'bg-neutral-950 dark:bg-white'
            : 'bg-neutral-300 dark:bg-neutral-700'
        }`}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 32 }}
          className={`h-4 w-4 rounded-full shadow-xs ${
            checked
              ? 'ml-auto bg-white dark:bg-neutral-950'
              : 'mr-auto bg-white dark:bg-neutral-200'
          }`}
        />
      </span>
    </button>
  )
}
