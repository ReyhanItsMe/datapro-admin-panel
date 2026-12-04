import { create } from 'zustand'

export type ConnectionEngine = 'postgresql' | 'mysql' | 'mariadb' | 'sqlite'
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
  status: ConnectionStatus
  latencyMs: number
  lastTestedAt: string
}

interface ConnectionState {
  connections: ConnectionProfile[]
  addConnection: (
    payload: Omit<
      ConnectionProfile,
      'id' | 'status' | 'latencyMs' | 'lastTestedAt'
    >,
  ) => void
  updateConnection: (
    id: string,
    payload: Omit<
      ConnectionProfile,
      'id' | 'status' | 'latencyMs' | 'lastTestedAt'
    >,
  ) => void
  deleteConnection: (id: string) => void
  toggleConnect: (id: string) => void
  recordTestResult: (id: string, latencyMs: number) => void
}

const INITIAL_CONNECTIONS: ConnectionProfile[] = [
  {
    id: 'conn-pg',
    name: 'Local PostgreSQL',
    engine: 'postgresql',
    group: 'Local',
    host: '127.0.0.1',
    port: '5432',
    database: 'datapro_core',
    username: 'postgres',
    ssl: false,
    status: 'connected',
    latencyMs: 11,
    lastTestedAt: '2 menit lalu',
  },
  {
    id: 'conn-mysql',
    name: 'Local MySQL 8',
    engine: 'mysql',
    group: 'Development',
    host: '127.0.0.1',
    port: '3306',
    database: 'ecommerce_id',
    username: 'root',
    ssl: false,
    status: 'connected',
    latencyMs: 16,
    lastTestedAt: '5 menit lalu',
  },
  {
    id: 'conn-maria',
    name: 'MariaDB Dev',
    engine: 'mariadb',
    group: 'Development',
    host: '127.0.0.1',
    port: '3307',
    database: 'inventory_dev',
    username: 'dev_user',
    ssl: true,
    status: 'disconnected',
    latencyMs: 24,
    lastTestedAt: '18 menit lalu',
  },
  {
    id: 'conn-sqlite',
    name: 'App Local SQLite',
    engine: 'sqlite',
    group: 'Local',
    host: 'localhost',
    port: '-',
    database: 'main',
    username: 'local',
    filePath: 'storage/app.sqlite',
    ssl: false,
    status: 'connected',
    latencyMs: 3,
    lastTestedAt: 'Baru saja',
  },
]

export const useConnectionStore = create<ConnectionState>((set) => ({
  connections: INITIAL_CONNECTIONS,
  addConnection: (payload) =>
    set((state) => ({
      connections: [
        {
          ...payload,
          id: `conn-${Date.now()}`,
          status: 'disconnected',
          latencyMs: 0,
          lastTestedAt: 'Belum diuji',
        },
        ...state.connections,
      ],
    })),
  updateConnection: (id, payload) =>
    set((state) => ({
      connections: state.connections.map((conn) =>
        conn.id === id ? { ...conn, ...payload } : conn,
      ),
    })),
  deleteConnection: (id) =>
    set((state) => ({
      connections: state.connections.filter((conn) => conn.id !== id),
    })),
  toggleConnect: (id) =>
    set((state) => ({
      connections: state.connections.map((conn) =>
        conn.id === id
          ? {
              ...conn,
              status:
                conn.status === 'connected' ? 'disconnected' : 'connected',
            }
          : conn,
      ),
    })),
  recordTestResult: (id, latencyMs) =>
    set((state) => ({
      connections: state.connections.map((conn) =>
        conn.id === id
          ? {
              ...conn,
              latencyMs,
              lastTestedAt: 'Baru saja',
            }
          : conn,
      ),
    })),
}))
