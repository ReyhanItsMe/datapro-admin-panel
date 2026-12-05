import { create } from 'zustand'
import { getIsDesktopViewport } from '../hooks/useIsDesktop'

export type ActiveEngineKind = 'sql' | 'mongodb' | 'redis'

interface SidebarState {
  leftOpen: boolean
  rightOpen: boolean
  leftWidth: number
  rightWidth: number
  selectedNodeId: string
  selectedNodeLabel: string
  selectedEngineKind: ActiveEngineKind
  activeFeatureId: string
  setLeftOpen: (open: boolean) => void
  setRightOpen: (open: boolean) => void
  setLeftWidth: (width: number) => void
  setRightWidth: (width: number) => void
  toggleLeft: (isDesktop?: boolean) => void
  toggleRight: (isDesktop?: boolean) => void
  closeAll: () => void
  selectDatabaseNode: (
    id: string,
    label: string,
    engineKind?: ActiveEngineKind,
  ) => void
  setActiveFeature: (featureId: string) => void
  syncViewportDefaults: (isDesktop: boolean) => void
}

const initialDesktop = getIsDesktopViewport()

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export const useSidebarStore = create<SidebarState>((set) => ({
  leftOpen: initialDesktop,
  rightOpen: false,
  leftWidth: 280,
  rightWidth: 272,
  selectedNodeId: 'pg-datapro_core-users',
  selectedNodeLabel: 'Local PostgreSQL / datapro_core / users',
  selectedEngineKind: 'sql',
  activeFeatureId: 'dashboard',
  setLeftOpen: (leftOpen) => set({ leftOpen }),
  setRightOpen: (rightOpen) => set({ rightOpen }),
  setLeftWidth: (width) => set({ leftWidth: clamp(width, 220, 420) }),
  setRightWidth: (width) => set({ rightWidth: clamp(width, 230, 380) }),
  toggleLeft: (isDesktop = getIsDesktopViewport()) =>
    set((state) => {
      const next = !state.leftOpen
      return {
        leftOpen: next,
        rightOpen: !isDesktop && next ? false : state.rightOpen,
      }
    }),
  toggleRight: (isDesktop = getIsDesktopViewport()) =>
    set((state) => {
      const next = !state.rightOpen
      return {
        rightOpen: next,
        leftOpen: !isDesktop && next ? false : state.leftOpen,
      }
    }),
  closeAll: () => set({ leftOpen: false, rightOpen: false }),
  selectDatabaseNode: (selectedNodeId, selectedNodeLabel, engineKind) =>
    set((state) => ({
      selectedNodeId,
      selectedNodeLabel,
      selectedEngineKind: engineKind ?? state.selectedEngineKind,
    })),
  setActiveFeature: (activeFeatureId) => set({ activeFeatureId }),
  syncViewportDefaults: (isDesktop) =>
    set((state) => {
      if (!isDesktop && state.leftOpen && state.rightOpen) {
        return { rightOpen: false }
      }
      return state
    }),
}))
