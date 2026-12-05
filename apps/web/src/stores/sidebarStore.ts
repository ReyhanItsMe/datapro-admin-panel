import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getIsDesktopViewport } from '../hooks/useIsDesktop'
import type { DatabaseTableEntryDto } from '../types/api'
import { getSafeLocalStorage } from './persistStorage'

export type ActiveEngineKind = 'sql' | 'mongodb' | 'redis'

interface SidebarState {
  leftOpen: boolean
  rightOpen: boolean
  desktopLeftOpen: boolean
  desktopRightOpen: boolean
  leftWidth: number
  rightWidth: number
  selectedNodeId: string
  selectedNodeLabel: string
  selectedEngineKind: ActiveEngineKind
  selectedConnectionId: string | null
  selectedDatabaseName: string | null
  selectedTableName: string | null
  activeFeatureId: string
  databasesByConnection: Record<string, string[]>
  tablesByConnection: Record<string, DatabaseTableEntryDto[]>
  tablesByDatabase: Record<string, DatabaseTableEntryDto[]>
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
    connectionId?: string | null,
    tableName?: string | null,
    databaseName?: string | null,
  ) => void
  setConnectionObjects: (
    connectionId: string,
    databases: string[],
    tables: DatabaseTableEntryDto[],
  ) => void
  setDatabaseTables: (
    connectionId: string,
    databaseName: string,
    tables: DatabaseTableEntryDto[],
  ) => void
  clearConnectionObjects: (connectionId: string) => void
  setActiveFeature: (featureId: string) => void
  syncViewportDefaults: (isDesktop: boolean) => void
}

const initialDesktop = getIsDesktopViewport()

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      leftOpen: initialDesktop,
      rightOpen: false,
      desktopLeftOpen: true,
      desktopRightOpen: false,
      leftWidth: 280,
      rightWidth: 272,
      selectedNodeId: '',
      selectedNodeLabel: 'Belum ada objek dipilih',
      selectedEngineKind: 'sql',
      selectedConnectionId: null,
      selectedDatabaseName: null,
      selectedTableName: null,
      activeFeatureId: 'dashboard',
      databasesByConnection: {},
      tablesByConnection: {},
      tablesByDatabase: {},
      setLeftOpen: (leftOpen) =>
        set((state) => ({
          leftOpen,
          desktopLeftOpen: getIsDesktopViewport()
            ? leftOpen
            : state.desktopLeftOpen,
        })),
      setRightOpen: (rightOpen) =>
        set((state) => ({
          rightOpen,
          desktopRightOpen: getIsDesktopViewport()
            ? rightOpen
            : state.desktopRightOpen,
        })),
      setLeftWidth: (width) => set({ leftWidth: clamp(width, 220, 420) }),
      setRightWidth: (width) => set({ rightWidth: clamp(width, 230, 380) }),
      toggleLeft: (isDesktop = getIsDesktopViewport()) =>
        set((state) => {
          const next = !state.leftOpen
          return {
            leftOpen: next,
            desktopLeftOpen: isDesktop ? next : state.desktopLeftOpen,
            rightOpen: !isDesktop && next ? false : state.rightOpen,
          }
        }),
      toggleRight: (isDesktop = getIsDesktopViewport()) =>
        set((state) => {
          const next = !state.rightOpen
          return {
            rightOpen: next,
            desktopRightOpen: isDesktop ? next : state.desktopRightOpen,
            leftOpen: !isDesktop && next ? false : state.leftOpen,
          }
        }),
      closeAll: () =>
        set((state) => ({
          leftOpen: false,
          rightOpen: false,
          ...(getIsDesktopViewport()
            ? { desktopLeftOpen: false, desktopRightOpen: false }
            : {
                desktopLeftOpen: state.desktopLeftOpen,
                desktopRightOpen: state.desktopRightOpen,
              }),
        })),
      selectDatabaseNode: (
        selectedNodeId,
        selectedNodeLabel,
        engineKind,
        connectionId,
        tableName,
        databaseName,
      ) =>
        set((state) => ({
          selectedNodeId,
          selectedNodeLabel,
          selectedEngineKind: engineKind ?? state.selectedEngineKind,
          selectedConnectionId:
            connectionId !== undefined
              ? connectionId
              : state.selectedConnectionId,
          selectedTableName:
            tableName !== undefined ? tableName : state.selectedTableName,
          selectedDatabaseName:
            databaseName !== undefined
              ? databaseName
              : state.selectedDatabaseName,
        })),
      setConnectionObjects: (connectionId, databases, tables) =>
        set((state) => {
          const defaultDb = databases[0] ?? 'main'
          return {
            databasesByConnection: {
              ...state.databasesByConnection,
              [connectionId]: databases,
            },
            tablesByConnection: {
              ...state.tablesByConnection,
              [connectionId]: tables,
            },
            tablesByDatabase: {
              ...state.tablesByDatabase,
              [`${connectionId}::${defaultDb}`]: tables,
            },
          }
        }),
      setDatabaseTables: (connectionId, databaseName, tables) =>
        set((state) => ({
          tablesByDatabase: {
            ...state.tablesByDatabase,
            [`${connectionId}::${databaseName}`]: tables,
          },
          ...(state.databasesByConnection[connectionId]?.[0] === databaseName
            ? {
                tablesByConnection: {
                  ...state.tablesByConnection,
                  [connectionId]: tables,
                },
              }
            : {}),
        })),
      clearConnectionObjects: (connectionId) =>
        set((state) => {
          const nextDbs = { ...state.databasesByConnection }
          const nextTables = { ...state.tablesByConnection }
          const nextTablesByDb = { ...state.tablesByDatabase }
          delete nextDbs[connectionId]
          delete nextTables[connectionId]
          for (const key of Object.keys(nextTablesByDb)) {
            if (key.startsWith(`${connectionId}::`)) {
              delete nextTablesByDb[key]
            }
          }
          return {
            databasesByConnection: nextDbs,
            tablesByConnection: nextTables,
            tablesByDatabase: nextTablesByDb,
          }
        }),
      setActiveFeature: (activeFeatureId) => set({ activeFeatureId }),
      syncViewportDefaults: (isDesktop) =>
        set((state) => {
          if (isDesktop) {
            return {
              leftOpen: state.desktopLeftOpen,
              rightOpen: state.desktopRightOpen,
            }
          }
          if (state.leftOpen && state.rightOpen) {
            return { rightOpen: false }
          }
          return state
        }),
    }),
    {
      name: 'datapro.sidebar.v2',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        desktopLeftOpen: state.desktopLeftOpen,
        desktopRightOpen: state.desktopRightOpen,
        leftWidth: state.leftWidth,
        rightWidth: state.rightWidth,
        selectedNodeId: state.selectedNodeId,
        selectedNodeLabel: state.selectedNodeLabel,
        selectedEngineKind: state.selectedEngineKind,
        selectedConnectionId: state.selectedConnectionId,
        selectedDatabaseName: state.selectedDatabaseName,
        selectedTableName: state.selectedTableName,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return
        if (getIsDesktopViewport()) {
          state.leftOpen = state.desktopLeftOpen
          state.rightOpen = state.desktopRightOpen
        } else {
          state.leftOpen = false
          state.rightOpen = false
        }
      },
    },
  ),
)
