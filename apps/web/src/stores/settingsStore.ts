import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { settingsService } from '../services/dataproService'
import type { AppSettingsDto } from '../types/api'
import { useAuthStore } from './authStore'
import { getSafeLocalStorage } from './persistStorage'
import { useThemeStore } from './themeStore'

export const DEFAULT_RUNTIME_SETTINGS: AppSettingsDto = {
  displayName: '',
  workspaceTitle: 'DataPro Workspace',
  theme: 'system',
  queryTimeoutMs: 30_000,
  maxResultRows: 500,
  defaultPageSize: 50,
  confirmDestructiveSql: true,
  showExecutionMetrics: true,
  compactMode: false,
  storagePath: './storage',
  serverHost: '127.0.0.1',
  serverPort: 8080,
}

interface SettingsState {
  settings: AppSettingsDto
  loadedFromServer: boolean
  syncSettings: () => Promise<AppSettingsDto>
  saveSettings: (next: Partial<AppSettingsDto>) => Promise<AppSettingsDto>
  resetSettings: () => Promise<AppSettingsDto>
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_RUNTIME_SETTINGS,
      loadedFromServer: false,
      syncSettings: async () => {
        try {
          const remote = await settingsService.get()
          set({ settings: remote, loadedFromServer: true })
          useThemeStore.getState().setPreference(remote.theme)
          if (remote.displayName.trim()) {
            useAuthStore.getState().setDisplayName(remote.displayName.trim())
          }
          return remote
        } catch {
          return get().settings
        }
      },
      saveSettings: async (next) => {
        const merged: AppSettingsDto = {
          ...get().settings,
          ...next,
        }
        const payload = {
          displayName: merged.displayName,
          workspaceTitle: merged.workspaceTitle,
          theme: merged.theme,
          queryTimeoutMs: merged.queryTimeoutMs,
          maxResultRows: merged.maxResultRows,
          defaultPageSize: merged.defaultPageSize,
          confirmDestructiveSql: merged.confirmDestructiveSql,
          showExecutionMetrics: merged.showExecutionMetrics,
          compactMode: merged.compactMode,
        }

        const saved = await settingsService.update(payload)
        set({ settings: saved, loadedFromServer: true })
        useThemeStore.getState().setPreference(saved.theme)
        useAuthStore.getState().setDisplayName(saved.displayName)
        return saved
      },
      resetSettings: async () => {
        return get().saveSettings({
          displayName: '',
          workspaceTitle: 'DataPro Workspace',
          theme: 'system',
          queryTimeoutMs: 30_000,
          maxResultRows: 500,
          defaultPageSize: 50,
          confirmDestructiveSql: true,
          showExecutionMetrics: true,
          compactMode: false,
        })
      },
    }),
    {
      name: 'datapro.settings.v1',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        settings: state.settings,
      }),
    },
  ),
)
