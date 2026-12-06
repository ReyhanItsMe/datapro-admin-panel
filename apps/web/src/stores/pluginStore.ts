import { create } from 'zustand'
import { pluginsService } from '../services/dataproService'
import type { PluginManifestDto } from '../types/api'

interface PluginStoreState {
  plugins: PluginManifestDto[]
  loading: boolean
  loaded: boolean
  loadPlugins: (force?: boolean) => Promise<PluginManifestDto[]>
  trustPlugin: (id: string) => Promise<PluginManifestDto>
  togglePlugin: (id: string, enabled: boolean) => Promise<PluginManifestDto>
  registerPlugin: (payload: {
    id: string
    name: string
    version: string
    description: string
    permissions: string[]
  }) => Promise<PluginManifestDto>
  removePlugin: (id: string) => Promise<void>
}

export const usePluginStore = create<PluginStoreState>()((set, get) => ({
  plugins: [],
  loading: false,
  loaded: false,
  loadPlugins: async (force = false) => {
    if (!force && (get().loaded || get().loading)) {
      return get().plugins
    }
    set({ loading: true })
    try {
      const list = await pluginsService.list()
      set({ plugins: list, loading: false, loaded: true })
      return list
    } catch {
      set({ loading: false })
      return get().plugins
    }
  },
  trustPlugin: async (id) => {
    const updated = await pluginsService.trust(id)
    set((state) => ({
      plugins: state.plugins.map((p) => (p.id === id ? updated : p)),
    }))
    return updated
  },
  togglePlugin: async (id, enabled) => {
    const updated = await pluginsService.toggle(id, enabled)
    set((state) => ({
      plugins: state.plugins.map((p) => (p.id === id ? updated : p)),
    }))
    return updated
  },
  registerPlugin: async (payload) => {
    const created = await pluginsService.register(payload)
    set((state) => ({
      plugins: [...state.plugins, created],
      loaded: true,
    }))
    return created
  },
  removePlugin: async (id) => {
    await pluginsService.remove(id)
    set((state) => ({
      plugins: state.plugins.filter((p) => p.id !== id),
    }))
  },
}))
