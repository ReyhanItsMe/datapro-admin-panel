import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getSafeLocalStorage } from './persistStorage'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

interface ThemeState {
  preference: ThemePreference
  systemIsDark: boolean
  setPreference: (preference: ThemePreference) => void
  setSystemIsDark: (isDark: boolean) => void
  cyclePreference: () => void
}

function getInitialSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      preference: 'system',
      systemIsDark: getInitialSystemDark(),
      setPreference: (preference) => set({ preference }),
      setSystemIsDark: (systemIsDark) => set({ systemIsDark }),
      cyclePreference: () => {
        const order: ThemePreference[] = ['system', 'dark', 'light']
        const current = get().preference
        const next = order[(order.indexOf(current) + 1) % order.length]
        set({ preference: next })
      },
    }),
    {
      name: 'datapro.theme.v1',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        preference: state.preference,
      }),
    },
  ),
)

export function selectResolvedTheme(state: ThemeState): ResolvedTheme {
  if (state.preference === 'system') {
    return state.systemIsDark ? 'dark' : 'light'
  }
  return state.preference
}
