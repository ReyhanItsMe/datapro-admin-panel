import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getSafeLocalStorage } from '../../stores/persistStorage'

export interface QueryTabItem {
  id: string
  title: string
  sqlText: string
}

export interface QueryHistoryEntry {
  id: string
  connectionName: string
  sqlText: string
  durationMs: number
  rowCount: number
  executedAt: string
  ok: boolean
}

const DEFAULT_TABS: QueryTabItem[] = [
  {
    id: 'tab-1',
    title: 'Query 1',
    sqlText: '',
  },
]

interface QueryWorkspaceState {
  tabs: QueryTabItem[]
  activeTabId: string
  history: QueryHistoryEntry[]
  setTabs: (
    updater: QueryTabItem[] | ((prev: QueryTabItem[]) => QueryTabItem[]),
  ) => void
  setActiveTabId: (id: string) => void
  addHistoryEntry: (entry: QueryHistoryEntry) => void
  clearHistory: () => void
}

export const useQueryWorkspaceStore = create<QueryWorkspaceState>()(
  persist(
    (set) => ({
      tabs: DEFAULT_TABS,
      activeTabId: 'tab-1',
      history: [],
      setTabs: (updater) =>
        set((state) => ({
          tabs: typeof updater === 'function' ? updater(state.tabs) : updater,
        })),
      setActiveTabId: (activeTabId) => set({ activeTabId }),
      addHistoryEntry: (entry) =>
        set((state) => ({
          history: [entry, ...state.history.slice(0, 24)],
        })),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: 'datapro.query-workspace.v2',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        tabs: state.tabs,
        activeTabId: state.activeTabId,
        history: state.history,
      }),
    },
  ),
)
