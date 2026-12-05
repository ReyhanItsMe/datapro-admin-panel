import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { connectionsService, explorerService } from '../../services/dataproService'
import { getSafeLocalStorage } from '../../stores/persistStorage'
import { useSidebarStore } from '../../stores/sidebarStore'
import type {
  ConnectionProfileDto,
  ConnectionTestResultDto,
  CreateConnectionDto,
} from '../../types/api'

export type ConnectionEngine =
  | 'postgresql'
  | 'mysql'
  | 'mariadb'
  | 'sqlite'
  | 'mongodb'
  | 'redis'
export type ConnectionGroup = 'Local' | 'Development' | 'Production'
export type ConnectionStatus = 'connected' | 'disconnected'

export interface ConnectionProfile {
  id: string
  name: string
  engine: ConnectionEngine
  group: ConnectionGroup
  host: string
  port: string
  database: string
  username: string
  filePath?: string
  ssl: boolean
  hasPassword?: boolean
  hasCustomSsl?: boolean
  sslRejectUnauthorized?: boolean
  sshEnabled?: boolean
  sshHost?: string
  sshPort?: number
  sshUsername?: string
  sshAuthMethod?: 'password' | 'privateKey'
  hasSshSecret?: boolean
  status: ConnectionStatus
  latencyMs: number
  lastTestedAt: string
}

function mapDtoToProfile(dto: ConnectionProfileDto): ConnectionProfile {
  const normalizedEngine: ConnectionEngine =
    dto.engine === 'postgresql' ||
    dto.engine === 'mysql' ||
    dto.engine === 'mariadb' ||
    dto.engine === 'sqlite' ||
    dto.engine === 'mongodb' ||
    dto.engine === 'redis'
      ? dto.engine
      : 'sqlite'

  return {
    id: dto.id,
    name: dto.name,
    engine: normalizedEngine,
    group: dto.group,
    host: dto.host,
    port: normalizedEngine === 'sqlite' ? '-' : String(dto.port),
    database: dto.database,
    username: dto.username,
    filePath: dto.filePath,
    ssl: dto.ssl,
    hasPassword: dto.hasPassword,
    hasCustomSsl: dto.hasCustomSsl,
    sslRejectUnauthorized: dto.sslRejectUnauthorized,
    sshEnabled: dto.sshEnabled,
    sshHost: dto.sshHost,
    sshPort: dto.sshPort,
    sshUsername: dto.sshUsername,
    sshAuthMethod: dto.sshAuthMethod,
    hasSshSecret: dto.hasSshSecret,
    status: dto.status === 'connected' ? 'connected' : 'disconnected',
    latencyMs: dto.lastLatencyMs ?? 0,
    lastTestedAt: dto.lastTestedAt ?? 'Belum diuji',
  }
}

interface ConnectionState {
  connections: ConnectionProfile[]
  loading: boolean
  loadedFromServer: boolean
  loadConnections: () => Promise<ConnectionProfile[]>
  addConnection: (payload: CreateConnectionDto) => Promise<ConnectionProfile>
  updateConnection: (
    id: string,
    payload: Partial<CreateConnectionDto>,
  ) => Promise<ConnectionProfile>
  deleteConnection: (id: string) => Promise<void>
  testConnection: (id: string) => Promise<ConnectionTestResultDto>
  toggleConnect: (id: string) => Promise<ConnectionProfile>
}

export const useConnectionStore = create<ConnectionState>()(
  persist(
    (set, get) => ({
      connections: [],
      loading: false,
      loadedFromServer: false,
      loadConnections: async () => {
        set({ loading: true })
        try {
          const list = await connectionsService.list()
          const mapped = list.map(mapDtoToProfile)
          set({
            connections: mapped,
            loading: false,
            loadedFromServer: true,
          })
          // Sync objects for connected profiles
          const sidebar = useSidebarStore.getState()
          for (const conn of mapped) {
            if (conn.status === 'connected') {
              void Promise.all([
                explorerService.getDatabases(conn.id),
                explorerService.getTables(conn.id),
              ])
                .then(([dbs, tables]) => {
                  sidebar.setConnectionObjects(conn.id, dbs, tables)
                })
                .catch(() => {
                  // Ignore background fetch error; page views handle errors explicitly
                })
            } else {
              sidebar.clearConnectionObjects(conn.id)
            }
          }
          return mapped
        } catch {
          set({ loading: false })
          return get().connections
        }
      },
      addConnection: async (payload) => {
        const created = await connectionsService.create(payload)
        const profile = mapDtoToProfile(created)
        set((state) => ({
          connections: [profile, ...state.connections],
          loadedFromServer: true,
        }))
        return profile
      },
      updateConnection: async (id, payload) => {
        const updated = await connectionsService.update(id, payload)
        const profile = mapDtoToProfile(updated)
        set((state) => ({
          connections: state.connections.map((conn) =>
            conn.id === id ? profile : conn,
          ),
        }))
        return profile
      },
      deleteConnection: async (id) => {
        await connectionsService.remove(id)
        useSidebarStore.getState().clearConnectionObjects(id)
        set((state) => ({
          connections: state.connections.filter((conn) => conn.id !== id),
        }))
      },
      testConnection: async (id) => {
        const result = await connectionsService.test(id)
        if (result.ok) {
          set((state) => ({
            connections: state.connections.map((conn) =>
              conn.id === id
                ? {
                    ...conn,
                    latencyMs: result.latencyMs,
                    lastTestedAt: 'Baru saja',
                  }
                : conn,
            ),
          }))
        }
        return result
      },
      toggleConnect: async (id) => {
        const current = get().connections.find((c) => c.id === id)
        const dto =
          current?.status === 'connected'
            ? await connectionsService.disconnect(id)
            : await connectionsService.connect(id)
        const profile = mapDtoToProfile(dto)
        const sidebar = useSidebarStore.getState()
        if (profile.status === 'connected') {
          try {
            const [dbs, tables] = await Promise.all([
              explorerService.getDatabases(id),
              explorerService.getTables(id),
            ])
            sidebar.setConnectionObjects(id, dbs, tables)
          } catch {
            // Let explicit views surface errors if metadata fails
          }
        } else {
          sidebar.clearConnectionObjects(id)
        }
        set((state) => ({
          connections: state.connections.map((conn) =>
            conn.id === id ? profile : conn,
          ),
        }))
        return profile
      },
    }),
    {
      name: 'datapro.connections.v1',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        connections: state.connections,
      }),
    },
  ),
)
