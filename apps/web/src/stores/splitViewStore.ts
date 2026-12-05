import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ROUTES, type AppRoutePath } from '../router/routes'
import { getSafeLocalStorage } from './persistStorage'

export type SplitScreenMode = 'single' | 'horizontal' | 'vertical'
export type ActiveSplitPane = 1 | 2

interface SplitViewState {
  mode: SplitScreenMode
  activePane: ActiveSplitPane
  secondaryRoute: AppRoutePath
  ratio: number // 0.25 - 0.75 (Pane 1 proportion)
  pickerOpen: boolean
  setMode: (mode: SplitScreenMode) => void
  setActivePane: (pane: ActiveSplitPane) => void
  setSecondaryRoute: (route: AppRoutePath) => void
  setRatio: (ratio: number) => void
  setPickerOpen: (open: boolean) => void
  openSplitWithRoute: (
    mode: Exclude<SplitScreenMode, 'single'>,
    route: AppRoutePath,
  ) => void
  closeSplit: () => void
}

function clampRatio(value: number): number {
  return Math.min(0.75, Math.max(0.25, value))
}

export const useSplitViewStore = create<SplitViewState>()(
  persist(
    (set) => ({
      mode: 'single',
      activePane: 1,
      secondaryRoute: ROUTES.DATA_BROWSER,
      ratio: 0.5,
      pickerOpen: false,
      setMode: (mode) =>
        set((state) => ({
          mode,
          activePane:
            mode === 'single'
              ? 1
              : state.mode === 'single'
                ? 2
                : state.activePane,
        })),
      setActivePane: (activePane) => set({ activePane }),
      setSecondaryRoute: (secondaryRoute) => set({ secondaryRoute }),
      setRatio: (ratio) => set({ ratio: clampRatio(ratio) }),
      setPickerOpen: (pickerOpen) => set({ pickerOpen }),
      openSplitWithRoute: (mode, secondaryRoute) =>
        set({ mode, secondaryRoute, activePane: 2 }),
      closeSplit: () =>
        set({ mode: 'single', activePane: 1, pickerOpen: false }),
    }),
    {
      name: 'datapro.splitview.v1',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        mode: state.mode,
        activePane: state.activePane,
        secondaryRoute: state.secondaryRoute,
        ratio: state.ratio,
      }),
    },
  ),
)
