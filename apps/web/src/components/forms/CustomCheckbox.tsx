import { motion } from 'motion/react'
import { Check, Minus } from 'lucide-react'

interface CustomCheckboxProps {
  checked: boolean
  indeterminate?: boolean
  onChange: (checked: boolean) => void
  label?: string
  ariaLabel?: string
  disabled?: boolean
}

export function CustomCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  ariaLabel,
  disabled = false,
}: CustomCheckboxProps) {
  const isActive = checked || indeterminate

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
          isActive
            ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
            : 'border-neutral-300 bg-white hover:border-neutral-500 dark:border-neutral-700 dark:bg-[#181818] dark:hover:border-neutral-500'
        }`}
      >
        {isActive ? (
          <motion.span
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.12 }}
            className="inline-flex"
          >
            {indeterminate ? (
              <Minus className="h-3 w-3 stroke-[2.5]" />
            ) : (
              <Check className="h-3 w-3 stroke-[2.5]" />
            )}
          </motion.span>
        ) : null}
      </span>
      {label ? (
        <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
          {label}
        </span>
      ) : null}
    </button>
  )
}
