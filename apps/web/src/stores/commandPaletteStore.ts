import { create } from 'zustand'

interface CommandPaletteState {
  open: boolean
  shortcutsOpen: boolean
  setOpen: (open: boolean) => void
  toggleOpen: () => void
  setShortcutsOpen: (open: boolean) => void
}

export const useCommandPaletteStore = create<CommandPaletteState>((set) => ({
  open: false,
  shortcutsOpen: false,
  setOpen: (open) => set({ open }),
  toggleOpen: () => set((state) => ({ open: !state.open })),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
}))
