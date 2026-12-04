import { create } from 'zustand'
import { getIsDesktopViewport } from '../hooks/useIsDesktop'

interface SidebarState {
  leftOpen: boolean
  rightOpen: boolean
  selectedNodeId: string
  selectedNodeLabel: string
  activeFeatureId: string
  setLeftOpen: (open: boolean) => void
  setRightOpen: (open: boolean) => void
  toggleLeft: (isDesktop?: boolean) => void
  toggleRight: (isDesktop?: boolean) => void
  closeAll: () => void
  selectDatabaseNode: (id: string, label: string) => void
  setActiveFeature: (featureId: string) => void
  syncViewportDefaults: (isDesktop: boolean) => void
}

const initialDesktop = getIsDesktopViewport()

export const useSidebarStore = create<SidebarState>((set) => ({
  leftOpen: initialDesktop,
  rightOpen: false,
  selectedNodeId: 'pg-datapro_core-users',
  selectedNodeLabel: 'Local PostgreSQL / datapro_core / users',
  activeFeatureId: 'dashboard',
  setLeftOpen: (leftOpen) => set({ leftOpen }),
  setRightOpen: (rightOpen) => set({ rightOpen }),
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
  selectDatabaseNode: (selectedNodeId, selectedNodeLabel) =>
    set({ selectedNodeId, selectedNodeLabel }),
  setActiveFeature: (activeFeatureId) => set({ activeFeatureId }),
  syncViewportDefaults: (isDesktop) =>
    set((state) => {
      if (!isDesktop && state.leftOpen && state.rightOpen) {
        return { rightOpen: false }
      }
      return state
    }),
}))
