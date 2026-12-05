import { Keyboard } from 'lucide-react'
import { CustomModal } from './CustomModal'

interface KeyboardShortcutsModalProps {
  open: boolean
  onClose: () => void
}

const SHORTCUT_GROUPS = [
  {
    group: 'Navigasi Global',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], label: 'Buka Command Palette' },
      { keys: ['Ctrl / ⌘', 'B'], label: 'Buka / tutup sidebar database kiri' },
      { keys: ['Ctrl / ⌘', '\\'], label: 'Buka / tutup sidebar fitur kanan' },
      { keys: ['Shift', '?'], label: 'Tampilkan daftar shortcut ini' },
    ],
  },
  {
    group: 'Query Workspace & Panel',
    items: [
      { keys: ['Ctrl / ⌘', 'Enter'], label: 'Jalankan SQL pada tab aktif' },
      { keys: ['Klik Kanan'], label: 'Buka menu konteks di DB Tree & Data Grid' },
      { keys: ['Double Click'], label: 'Reset ukuran split panel & sidebar' },
    ],
  },
]

export function KeyboardShortcutsModal({
  open,
  onClose,
}: KeyboardShortcutsModalProps) {
  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title="Pintasan Keyboard (Shortcuts)"
      description="Pintasan cepat untuk navigasi antar halaman, sidebar, dan eksekusi query."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {SHORTCUT_GROUPS.map((section) => (
          <div key={section.group}>
            <p className="mb-2 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase dark:text-neutral-500">
              {section.group}
            </p>
            <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {section.items.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
                >
                  <span className="text-neutral-700 dark:text-neutral-300">
                    {item.label}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {item.keys.map((key) => (
                      <kbd
                        key={key}
                        className="rounded border border-neutral-300 bg-neutral-100 px-2 py-0.5 font-mono text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-[#1c1c1c] dark:text-neutral-200"
                      >
                        {key}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        <div className="flex items-center justify-between border-t border-neutral-200 pt-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5" />
            Tekan Esc kapan saja untuk menutup modal
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-neutral-950 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Tutup
          </button>
        </div>
      </div>
    </CustomModal>
  )
}
