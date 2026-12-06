import { useMemo, useRef, useState } from 'react'
import { queryMode } from '@datapro/core'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import {
  Archive,
  ChevronRight,
  Columns2,
  Columns3,
  Copy,
  Database,
  Eye,
  FileJson,
  FolderClosed,
  FolderOpen,
  HardDrive,
  KeyRound,
  MoreVertical,
  Plug,
  PlugZap,
  Plus,
  RefreshCw,
  Search,
  Server,
  Table2,
  TableProperties,
  Terminal,
  Trash2,
  X,
} from 'lucide-react'
import {
  useConnectionStore,
  type ConnectionEngine,
} from '../../features/connection-manager/connectionStore'
import { useQueryWorkspaceStore } from '../../features/query-workspace/queryWorkspaceStore'
import { useLongPressContext } from '../../hooks/useLongPressContext'
import { ROUTES, type AppRoutePath } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { explorerService, queryService } from '../../services/dataproService'
import {
  useSidebarStore,
  type ActiveEngineKind,
} from '../../stores/sidebarStore'
import { useSplitViewStore } from '../../stores/splitViewStore'
import { useToastStore } from '../../stores/toastStore'
import type { DatabaseTableEntryDto } from '../../types/api'
import { quoteSqlId } from '../../utils/sqlIdentifier'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { CustomModal } from '../dialogs/CustomModal'
import { CustomCheckbox } from '../forms/CustomCheckbox'
import { CustomSelect, type SelectOption } from '../forms/CustomSelect'
import {
  CustomContextMenu,
  type ContextMenuItem,
} from '../navigation/CustomContextMenu'

interface SidebarTreeConnection {
  id: string
  name: string
  engine: ConnectionEngine
  status: 'connected' | 'disconnected'
  databases: Array<{
    id: string
    name: string
    tables: DatabaseTableEntryDto[]
    views: DatabaseTableEntryDto[]
  }>
}

function getEngineBadge(engine: ConnectionEngine): string {
  switch (engine) {
    case 'postgresql':
      return 'PG'
    case 'mysql':
      return 'MY'
    case 'mariadb':
      return 'MA'
    case 'sqlite':
      return 'SQ'
    case 'mongodb':
      return 'MG'
    case 'redis':
      return 'RD'
  }
}

function getEngineIcon(engine: ConnectionEngine) {
  if (engine === 'sqlite') return HardDrive
  if (engine === 'mongodb') return FileJson
  if (engine === 'redis') return KeyRound
  return Server
}

function toEngineKind(engine?: ConnectionEngine): ActiveEngineKind {
  if (engine === 'mongodb') return 'mongodb'
  if (engine === 'redis') return 'redis'
  return 'sql'
}

type NodeKind = 'connection' | 'database' | 'table' | 'view'

interface ContextMenuTarget {
  x: number
  y: number
  kind: NodeKind
  id: string
  name: string
  label: string
  engineKind: ActiveEngineKind
  connectionId: string
  isConnected?: boolean
  databaseName?: string
  tableName?: string | null
}

interface NewTableColumnDraft {
  id: string
  name: string
  type: 'INTEGER' | 'VARCHAR(255)' | 'TEXT' | 'REAL' | 'NUMERIC' | 'BLOB'
  primaryKey: boolean
  autoIncrement: boolean
  nullable: boolean
}

const COLUMN_TYPE_OPTIONS: SelectOption<NewTableColumnDraft['type']>[] = [
  { value: 'INTEGER', label: 'INTEGER' },
  { value: 'VARCHAR(255)', label: 'VARCHAR(255)' },
  { value: 'TEXT', label: 'TEXT' },
  { value: 'REAL', label: 'REAL' },
  { value: 'NUMERIC', label: 'NUMERIC' },
  { value: 'BLOB', label: 'BLOB' },
]

interface DatabaseSidebarContentProps {
  isDesktop: boolean
  widthPx: number
  onCloseMobile: () => void
}

function DatabaseSidebarContent({
  isDesktop,
  widthPx,
  onCloseMobile,
}: DatabaseSidebarContentProps) {
  const navigate = useNavigate()
  const pushToast = useToastStore((state) => state.pushToast)
  const openSplitWithRoute = useSplitViewStore(
    (state) => state.openSplitWithRoute,
  )
  const splitMode = useSplitViewStore((state) => state.mode)
  const activePane = useSplitViewStore((state) => state.activePane)
  const setSecondaryRoute = useSplitViewStore(
    (state) => state.setSecondaryRoute,
  )

  const connections = useConnectionStore((state) => state.connections)
  const toggleConnect = useConnectionStore((state) => state.toggleConnect)
  const databasesByConnection = useSidebarStore(
    (state) => state.databasesByConnection,
  )
  const tablesByDatabase = useSidebarStore((state) => state.tablesByDatabase)
  const selectedNodeId = useSidebarStore((state) => state.selectedNodeId)
  const selectDatabaseNode = useSidebarStore(
    (state) => state.selectDatabaseNode,
  )
  const setConnectionObjects = useSidebarStore(
    (state) => state.setConnectionObjects,
  )
  const setDatabaseTables = useSidebarStore((state) => state.setDatabaseTables)
  const setQueryTabs = useQueryWorkspaceStore((state) => state.setTabs)
  const setActiveQueryTabId = useQueryWorkspaceStore(
    (state) => state.setActiveTabId,
  )

  const [filterText, setFilterText] = useState('')
  const [expandedConnections, setExpandedConnections] = useState<
    Record<string, boolean>
  >({})
  const [expandedDatabases, setExpandedDatabases] = useState<
    Record<string, boolean>
  >({})
  const [contextTarget, setContextTarget] = useState<ContextMenuTarget | null>(
    null,
  )

  // Create Table Modal state
  const [createTableTarget, setCreateTableTarget] = useState<{
    connectionId: string
    connectionName: string
    databaseName: string
  } | null>(null)
  const [newTableName, setNewTableName] = useState('')
  const [newTableColumns, setNewTableColumns] = useState<NewTableColumnDraft[]>(
    [
      {
        id: 'col-1',
        name: 'id',
        type: 'INTEGER',
        primaryKey: true,
        autoIncrement: true,
        nullable: false,
      },
      {
        id: 'col-2',
        name: 'name',
        type: 'TEXT',
        primaryKey: false,
        autoIncrement: false,
        nullable: false,
      },
    ],
  )
  const [creatingTable, setCreatingTable] = useState(false)

  // Drop Table confirmation
  const [dropTableTarget, setDropTableTarget] = useState<{
    connectionId: string
    databaseName?: string
    tableName: string
    kind: 'table' | 'view'
  } | null>(null)

  const { getItemProps } = useLongPressContext<
    Omit<ContextMenuTarget, 'x' | 'y'>
  >((coords, payload) => {
    setContextTarget({ x: coords.x, y: coords.y, ...payload })
  })

  const refreshConnectionTree = async (
    connectionId: string,
    databaseName?: string,
  ) => {
    try {
      const [dbs, tables] = await Promise.all([
        explorerService.getDatabases(connectionId),
        explorerService.getTables(connectionId, databaseName),
      ])
      if (databaseName) {
        setDatabaseTables(connectionId, databaseName, tables)
      } else {
        setConnectionObjects(connectionId, dbs, tables)
      }
      pushToast({ title: 'Daftar tabel diperbarui', variant: 'info' })
    } catch (error) {
      pushToast({
        title: 'Gagal memperbarui daftar tabel',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa status koneksi.',
        variant: 'error',
      })
    }
  }

  const openMenuAtButton = (
    event: React.MouseEvent<HTMLButtonElement>,
    payload: Omit<ContextMenuTarget, 'x' | 'y'>,
  ) => {
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    setContextTarget({
      x: Math.round(rect.right),
      y: Math.round(rect.bottom + 4),
      ...payload,
    })
  }

  const liveTree = useMemo<SidebarTreeConnection[]>(() => {
    return connections.map((conn) => {
      const dbNames =
        conn.status === 'connected'
          ? (databasesByConnection[conn.id] ?? [conn.database || 'main'])
          : []

      return {
        id: conn.id,
        name: conn.name,
        engine: conn.engine,
        status: conn.status,
        databases: dbNames.map((dbName) => {
          const entries =
            conn.status === 'connected'
              ? (tablesByDatabase[`${conn.id}::${dbName}`] ?? [])
              : []
          return {
            id: `${conn.id}::${dbName}`,
            name: dbName,
            tables: entries.filter((e) => e.type === 'table'),
            views: entries.filter((e) => e.type === 'view'),
          }
        }),
      }
    })
  }, [connections, databasesByConnection, tablesByDatabase])

  const normalizedFilter = filterText.trim().toLowerCase()

  const filteredTree = useMemo<SidebarTreeConnection[]>(() => {
    if (!normalizedFilter) {
      return liveTree
    }

    return liveTree
      .map((conn) => {
        const connMatches = conn.name.toLowerCase().includes(normalizedFilter)
        const matchedDatabases = conn.databases
          .map((db) => {
            const dbMatches = db.name.toLowerCase().includes(normalizedFilter)
            const matchedTables = db.tables.filter((t) =>
              t.name.toLowerCase().includes(normalizedFilter),
            )
            const matchedViews = db.views.filter((v) =>
              v.name.toLowerCase().includes(normalizedFilter),
            )

            if (
              connMatches ||
              dbMatches ||
              matchedTables.length > 0 ||
              matchedViews.length > 0
            ) {
              return {
                ...db,
                tables: connMatches || dbMatches ? db.tables : matchedTables,
                views: connMatches || dbMatches ? db.views : matchedViews,
              }
            }
            return null
          })
          .filter((db): db is NonNullable<typeof db> => db !== null)

        if (connMatches || matchedDatabases.length > 0) {
          return {
            ...conn,
            databases: connMatches ? conn.databases : matchedDatabases,
          }
        }
        return null
      })
      .filter((conn): conn is NonNullable<typeof conn> => conn !== null)
  }, [liveTree, normalizedFilter])

  const toggleConnection = (connId: string) => {
    setExpandedConnections((prev) => ({
      ...prev,
      [connId]: prev[connId] === undefined ? false : !prev[connId],
    }))
  }

  const toggleDatabase = (
    dbId: string,
    connectionId: string,
    dbName: string,
  ) => {
    const currentlyOpen = expandedDatabases[dbId] ?? false
    const nextOpen = !currentlyOpen
    setExpandedDatabases((prev) => ({
      ...prev,
      [dbId]: nextOpen,
    }))
    if (nextOpen && !tablesByDatabase[dbId]) {
      void explorerService
        .getTables(connectionId, dbName)
        .then((tables) => setDatabaseTables(connectionId, dbName, tables))
        .catch(() => undefined)
    }
  }

  const navigateToTarget = (route: AppRoutePath) => {
    if (isDesktop && splitMode !== 'single' && activePane === 2) {
      setSecondaryRoute(route)
    } else {
      void navigate({ to: route })
    }
    if (!isDesktop) onCloseMobile()
  }

  const handleSelectObject = (
    id: string,
    label: string,
    connectionId: string,
    tableName: string,
    databaseName: string,
  ) => {
    const engine = connections.find((c) => c.id === connectionId)?.engine
    selectDatabaseNode(
      id,
      label,
      toEngineKind(engine),
      connectionId,
      tableName,
      databaseName,
    )
    if (!isDesktop) {
      onCloseMobile()
    }
  }

  const openQueryForTable = (
    connectionId: string,
    label: string,
    nodeId: string,
    tableName: string,
    databaseName: string,
  ) => {
    const engine = connections.find((c) => c.id === connectionId)?.engine
    const engineKind = toEngineKind(engine)
    selectDatabaseNode(
      nodeId,
      label,
      engineKind,
      connectionId,
      tableName,
      databaseName,
    )
    const sqlText =
      queryMode(engine) === 'json'
        ? JSON.stringify(
            { collection: tableName, action: 'find', limit: 25 },
            null,
            2,
          )
        : queryMode(engine) === 'command'
          ? tableName === 'all_keys'
            ? 'KEYS *'
            : `GET "${tableName}"`
          : `SELECT * FROM ${quoteSqlId(tableName, engine)} LIMIT 25;`

    const newTabId = `tab-${Date.now()}`
    setQueryTabs((prev) => [
      ...prev,
      {
        id: newTabId,
        title: tableName,
        sqlText,
      },
    ])
    setActiveQueryTabId(newTabId)
    navigateToTarget(ROUTES.QUERY_WORKSPACE)
  }

  const openCreateTableModal = (
    connectionId: string,
    connectionName: string,
    databaseName: string,
  ) => {
    setNewTableName('')
    setNewTableColumns([
      {
        id: `col-${Date.now()}-1`,
        name: 'id',
        type: 'INTEGER',
        primaryKey: true,
        autoIncrement: true,
        nullable: false,
      },
      {
        id: `col-${Date.now()}-2`,
        name: 'name',
        type: 'TEXT',
        primaryKey: false,
        autoIncrement: false,
        nullable: false,
      },
    ])
    setCreateTableTarget({ connectionId, connectionName, databaseName })
  }

  const handleCreateTableSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()
    if (!createTableTarget) return

    const cleanTable = newTableName.trim().replace(/[^a-zA-Z0-9_]/g, '')
    if (!cleanTable) {
      pushToast({
        title: 'Nama tabel harus diisi (huruf, angka, underscore)',
        variant: 'error',
      })
      return
    }

    const validCols = newTableColumns
      .map((c) => ({ ...c, cleanName: c.name.trim().replace(/[^a-zA-Z0-9_]/g, '') }))
      .filter((c) => c.cleanName.length > 0)

    if (validCols.length === 0) {
      pushToast({ title: 'Tambahkan minimal 1 kolom valid', variant: 'error' })
      return
    }

    const engine = connections.find(
      (c) => c.id === createTableTarget.connectionId,
    )?.engine
    const isMysqlFamily = engine === 'mysql' || engine === 'mariadb'
    const isPostgres = engine === 'postgresql'

    const colDefs = validCols.map((col) => {
      const colType =
        isPostgres && col.primaryKey && col.autoIncrement && col.type === 'INTEGER'
          ? 'SERIAL'
          : col.type
      const parts = [`${quoteSqlId(col.cleanName, engine)} ${colType}`]
      if (col.primaryKey) {
        parts.push('PRIMARY KEY')
        if (col.autoIncrement && col.type === 'INTEGER' && !isPostgres) {
          parts.push(isMysqlFamily ? 'AUTO_INCREMENT' : 'AUTOINCREMENT')
        }
      } else if (!col.nullable) {
        parts.push('NOT NULL')
      }
      return parts.join(' ')
    })

    const ddl = `CREATE TABLE ${quoteSqlId(cleanTable, engine)} (\n  ${colDefs.join(',\n  ')}\n);`

    setCreatingTable(true)
    try {
      await queryService.execute(createTableTarget.connectionId, {
        query: ddl,
        database: createTableTarget.databaseName,
      })
      const tables = await explorerService.getTables(
        createTableTarget.connectionId,
        createTableTarget.databaseName,
      )
      setDatabaseTables(
        createTableTarget.connectionId,
        createTableTarget.databaseName,
        tables,
      )

      const nodeId = `${createTableTarget.connectionId}::${createTableTarget.databaseName}::${cleanTable}`
      selectDatabaseNode(
        nodeId,
        `${createTableTarget.connectionName} / ${createTableTarget.databaseName} / ${cleanTable}`,
        'sql',
        createTableTarget.connectionId,
        cleanTable,
        createTableTarget.databaseName,
      )

      pushToast({
        title: `Tabel "${cleanTable}" berhasil dibuat`,
        variant: 'success',
      })
      setCreateTableTarget(null)
      navigateToTarget(ROUTES.DATA_BROWSER)
    } catch (error) {
      pushToast({
        title: 'Gagal membuat tabel',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa nama tabel dan kolom.',
        variant: 'error',
      })
    } finally {
      setCreatingTable(false)
    }
  }

  const handleConfirmDropTable = async () => {
    if (!dropTableTarget) return
    const engine = connections.find(
      (c) => c.id === dropTableTarget.connectionId,
    )?.engine
    const quotedName = quoteSqlId(dropTableTarget.tableName, engine)
    const stmt =
      dropTableTarget.kind === 'view'
        ? `DROP VIEW IF EXISTS ${quotedName};`
        : `DROP TABLE IF EXISTS ${quotedName};`
    try {
      await queryService.execute(dropTableTarget.connectionId, {
        query: stmt,
        database: dropTableTarget.databaseName,
      })
      await refreshConnectionTree(
        dropTableTarget.connectionId,
        dropTableTarget.databaseName,
      )
      pushToast({
        title: `${dropTableTarget.kind === 'view' ? 'View' : 'Tabel'} "${dropTableTarget.tableName}" dihapus`,
        variant: 'info',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus tabel',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Terjadi kesalahan saat DROP TABLE.',
        variant: 'error',
      })
    } finally {
      setDropTableTarget(null)
    }
  }

  const contextMenuItems: ContextMenuItem[] = useMemo(() => {
    if (!contextTarget) return []
    const targetKind = contextTarget.engineKind

    if (contextTarget.kind === 'connection') {
      return [
        ...(contextTarget.isConnected
          ? [
              {
                id: 'conn-create-table',
                label:
                  targetKind === 'mongodb'
                    ? 'Tambah Collection Baru'
                    : 'Tambah Tabel Baru',
                icon: Plus,
                onSelect: () =>
                  openCreateTableModal(
                    contextTarget.connectionId,
                    contextTarget.name,
                    contextTarget.databaseName || 'main',
                  ),
              },
              {
                id: 'conn-refresh',
                label: 'Segarkan Daftar Objek',
                icon: RefreshCw,
                onSelect: () =>
                  void refreshConnectionTree(contextTarget.connectionId),
              },
              {
                id: 'conn-query',
                label: 'Buka Query Workspace',
                icon: Terminal,
                onSelect: () => {
                  selectDatabaseNode(
                    contextTarget.id,
                    contextTarget.label,
                    targetKind,
                    contextTarget.connectionId,
                    null,
                  )
                  navigateToTarget(ROUTES.QUERY_WORKSPACE)
                },
              },
            ]
          : []),
        {
          id: 'conn-toggle',
          label: contextTarget.isConnected
            ? 'Putuskan Koneksi'
            : 'Hubungkan Koneksi',
          icon: contextTarget.isConnected ? PlugZap : Plug,
          onSelect: () => {
            void toggleConnect(contextTarget.connectionId)
              .then((updated) => {
                pushToast({
                  title:
                    updated.status === 'connected'
                      ? `${updated.name} terhubung`
                      : `${updated.name} diputuskan`,
                  variant: updated.status === 'connected' ? 'success' : 'info',
                })
              })
              .catch((err) => {
                pushToast({
                  title: 'Gagal mengubah status koneksi',
                  description:
                    err instanceof ApiClientError
                      ? err.message
                      : 'Periksa pengaturan koneksi.',
                  variant: 'error',
                })
              })
          },
        },
        {
          id: 'conn-manage',
          label: 'Kelola di Connections',
          icon: Server,
          dividerBefore: true,
          onSelect: () => navigateToTarget(ROUTES.CONNECTIONS),
        },
      ]
    }

    if (contextTarget.kind === 'database') {
      const dbName = contextTarget.databaseName || contextTarget.name
      return [
        {
          id: 'db-open-explorer',
          label: 'Buka Database (Explorer)',
          icon: Database,
          onSelect: () => {
            selectDatabaseNode(
              contextTarget.id,
              contextTarget.label,
              targetKind,
              contextTarget.connectionId,
              null,
              dbName,
            )
            navigateToTarget(ROUTES.EXPLORER)
          },
        },
        {
          id: 'db-add-table',
          label:
            targetKind === 'mongodb'
              ? 'Tambah Collection Baru'
              : 'Tambah Tabel Baru',
          icon: Plus,
          onSelect: () =>
            openCreateTableModal(
              contextTarget.connectionId,
              contextTarget.label.split(' / ')[0] ?? contextTarget.name,
              dbName,
            ),
        },
        {
          id: 'db-query',
          label: 'Query Database',
          icon: Terminal,
          onSelect: () => {
            selectDatabaseNode(
              contextTarget.id,
              contextTarget.label,
              targetKind,
              contextTarget.connectionId,
              null,
              dbName,
            )
            navigateToTarget(ROUTES.QUERY_WORKSPACE)
          },
        },
        {
          id: 'db-export',
          label: 'Import / Export Database',
          icon: Archive,
          onSelect: () => {
            selectDatabaseNode(
              contextTarget.id,
              contextTarget.label,
              targetKind,
              contextTarget.connectionId,
              null,
              dbName,
            )
            navigateToTarget(ROUTES.IMPORT_EXPORT)
          },
        },
        {
          id: 'db-refresh',
          label: 'Segarkan Daftar Objek',
          icon: RefreshCw,
          dividerBefore: true,
          onSelect: () =>
            void refreshConnectionTree(contextTarget.connectionId, dbName),
        },
      ]
    }

    // Table or View
    const tableName = contextTarget.tableName ?? contextTarget.name
    const dbName = contextTarget.databaseName ?? 'main'
    return [
      {
        id: 'browse-data',
        label: 'Buka Data',
        icon: TableProperties,
        onSelect: () => {
          selectDatabaseNode(
            contextTarget.id,
            contextTarget.label,
            targetKind,
            contextTarget.connectionId,
            tableName,
            dbName,
          )
          navigateToTarget(ROUTES.DATA_BROWSER)
        },
      },
      ...(isDesktop
        ? [
            {
              id: 'open-split-data',
              label: 'Buka di Split Panel 2',
              icon: Columns2,
              onSelect: () => {
                selectDatabaseNode(
                  contextTarget.id,
                  contextTarget.label,
                  targetKind,
                  contextTarget.connectionId,
                  tableName,
                  dbName,
                )
                openSplitWithRoute('horizontal', ROUTES.DATA_BROWSER)
              },
            },
          ]
        : []),
      {
        id: 'open-structure',
        label: 'Kelola Struktur',
        icon: Columns3,
        onSelect: () => {
          selectDatabaseNode(
            contextTarget.id,
            contextTarget.label,
            targetKind,
            contextTarget.connectionId,
            tableName,
            dbName,
          )
          navigateToTarget(ROUTES.STRUCTURE)
        },
      },
      {
        id: 'open-explorer',
        label: 'Inspeksi Metadata',
        icon: Database,
        onSelect: () => {
          selectDatabaseNode(
            contextTarget.id,
            contextTarget.label,
            targetKind,
            contextTarget.connectionId,
            tableName,
            dbName,
          )
          navigateToTarget(ROUTES.EXPLORER)
        },
      },
      {
        id: 'open-query',
        label: 'Query Baru',
        icon: Terminal,
        onSelect: () =>
          openQueryForTable(
            contextTarget.connectionId,
            contextTarget.label,
            contextTarget.id,
            tableName,
            dbName,
          ),
      },
      {
        id: 'archive-table',
        label: 'Arsipkan / Ekspor',
        icon: Archive,
        onSelect: () => {
          selectDatabaseNode(
            contextTarget.id,
            contextTarget.label,
            targetKind,
            contextTarget.connectionId,
            tableName,
            dbName,
          )
          navigateToTarget(ROUTES.IMPORT_EXPORT)
        },
      },
      {
        id: 'copy-name',
        label: 'Salin Nama Tabel',
        icon: Copy,
        dividerBefore: true,
        onSelect: () => {
          void navigator.clipboard.writeText(tableName)
          pushToast({
            title: `"${tableName}" disalin ke clipboard`,
            variant: 'info',
          })
        },
      },
      {
        id: 'drop-table',
        label: contextTarget.kind === 'view' ? 'Hapus View' : 'Hapus Tabel',
        icon: Trash2,
        danger: true,
        onSelect: () =>
          setDropTableTarget({
            connectionId: contextTarget.connectionId,
            databaseName: dbName,
            tableName,
            kind: contextTarget.kind === 'view' ? 'view' : 'table',
          }),
      },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextTarget, isDesktop])

  const connectedCount = connections.filter(
    (c) => c.status === 'connected',
  ).length

  return (
    <div
      style={isDesktop ? { width: widthPx } : undefined}
      className="flex h-full w-72 flex-col bg-white dark:bg-[#111111]"
    >
      {/* Sidebar Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-neutral-200 px-4 dark:border-neutral-800">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#181818] dark:text-white">
            <Database className="h-4 w-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs font-semibold tracking-tight text-neutral-950 dark:text-white">
              Database Explorer
            </p>
            <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
              {connectedCount} aktif / {connections.length} profil
            </p>
          </div>
        </div>

        {!isDesktop ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup sidebar database"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Filter Input */}
      <div className="border-b border-neutral-200 p-3 dark:border-neutral-800">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Cari koneksi, tabel..."
            className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-1.5 pr-7 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-100 dark:placeholder:text-neutral-600 dark:focus:border-white"
          />
          {filterText ? (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Hapus filter"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Live Tree */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {connections.length === 0 ? (
          <div className="space-y-2.5 px-3 py-6 text-center">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Belum ada koneksi tersimpan.
            </p>
            <button
              type="button"
              onClick={() => navigateToTarget(ROUTES.CONNECTIONS)}
              className="rounded-lg border border-neutral-200 px-3 py-1.5 text-[11px] font-medium text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              Kelola Koneksi
            </button>
          </div>
        ) : filteredTree.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-neutral-400 dark:text-neutral-500">
            Tidak ada koneksi atau tabel yang cocok.
          </p>
        ) : (
          filteredTree.map((conn) => {
            const isConnOpen = normalizedFilter
              ? true
              : expandedConnections[conn.id] ?? conn.status === 'connected'
            const EngineIcon = getEngineIcon(conn.engine)

            return (
              <div key={conn.id} className="select-none">
                <div className="group flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 transition hover:bg-neutral-100 dark:hover:bg-[#1a1a1a]">
                  <button
                    type="button"
                    onClick={() => toggleConnection(conn.id)}
                    {...getItemProps({
                      kind: 'connection',
                      id: conn.id,
                      name: conn.name,
                      label: conn.name,
                      engineKind: toEngineKind(conn.engine),
                      connectionId: conn.id,
                      isConnected: conn.status === 'connected',
                      databaseName: conn.databases[0]?.name ?? 'main',
                    })}
                    className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left"
                  >
                    <motion.span
                      animate={{ rotate: isConnOpen ? 90 : 0 }}
                      transition={{ duration: 0.16 }}
                      className="inline-flex shrink-0 text-neutral-400 dark:text-neutral-500"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </motion.span>
                    <EngineIcon className="h-3.5 w-3.5 shrink-0 text-neutral-700 dark:text-neutral-300" />
                    <span className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      {conn.name}
                    </span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded border border-neutral-200 px-1 py-0.5 text-[9px] font-semibold text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                      {getEngineBadge(conn.engine)}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        conn.status === 'connected'
                          ? 'bg-neutral-900 dark:bg-white'
                          : 'bg-neutral-300 dark:bg-neutral-600'
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={`Aksi koneksi ${conn.name}`}
                      onClick={(e) =>
                        openMenuAtButton(e, {
                          kind: 'connection',
                          id: conn.id,
                          name: conn.name,
                          label: conn.name,
                          engineKind: toEngineKind(conn.engine),
                          connectionId: conn.id,
                          isConnected: conn.status === 'connected',
                          databaseName: conn.databases[0]?.name ?? 'main',
                        })
                      }
                      className="rounded p-0.5 text-neutral-400 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-white"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {isConnOpen ? (
                    <motion.div
                      key={`${conn.id}-dbs`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className="overflow-hidden pl-3.5"
                    >
                      <div className="mt-0.5 space-y-0.5 border-l border-neutral-200 pl-2 dark:border-neutral-800">
                        {conn.status !== 'connected' ? (
                          <button
                            type="button"
                            onClick={() => navigateToTarget(ROUTES.CONNECTIONS)}
                            className="w-full rounded-md px-2 py-1 text-left text-[11px] text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:text-neutral-500 dark:hover:bg-[#1a1a1a] dark:hover:text-neutral-300"
                          >
                            Terputus — hubungkan di Connections
                          </button>
                        ) : (
                          conn.databases.map((db, dbIdx) => {
                            const isDbOpen = normalizedFilter
                              ? true
                              : expandedDatabases[db.id] ?? dbIdx === 0
                            const totalObjects =
                              db.tables.length + db.views.length

                            return (
                              <div key={db.id}>
                                <div className="group flex items-center justify-between gap-1 rounded-md px-1.5 py-1 transition hover:bg-neutral-100 dark:hover:bg-[#1a1a1a]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleDatabase(db.id, conn.id, db.name)
                                    }
                                    {...getItemProps({
                                      kind: 'database',
                                      id: db.id,
                                      name: db.name,
                                      label: `${conn.name} / ${db.name}`,
                                      engineKind: toEngineKind(conn.engine),
                                      connectionId: conn.id,
                                      databaseName: db.name,
                                    })}
                                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                  >
                                    <motion.span
                                      animate={{ rotate: isDbOpen ? 90 : 0 }}
                                      transition={{ duration: 0.16 }}
                                      className="inline-flex shrink-0 text-neutral-400 dark:text-neutral-500"
                                    >
                                      <ChevronRight className="h-3 w-3" />
                                    </motion.span>
                                    {isDbOpen ? (
                                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-neutral-700 dark:text-neutral-300" />
                                    ) : (
                                      <FolderClosed className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
                                    )}
                                    <span className="truncate text-xs font-medium text-neutral-800 dark:text-neutral-200">
                                      {db.name}
                                    </span>
                                  </button>

                                  <div className="flex shrink-0 items-center gap-1">
                                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                                      {totalObjects}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Aksi database ${db.name}`}
                                      onClick={(e) =>
                                        openMenuAtButton(e, {
                                          kind: 'database',
                                          id: db.id,
                                          name: db.name,
                                          label: `${conn.name} / ${db.name}`,
                                          engineKind: toEngineKind(conn.engine),
                                          connectionId: conn.id,
                                          databaseName: db.name,
                                        })
                                      }
                                      className="rounded p-0.5 text-neutral-400 transition hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-white"
                                    >
                                      <MoreVertical className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <AnimatePresence initial={false}>
                                  {isDbOpen ? (
                                    <motion.div
                                      key={`${db.id}-items`}
                                      initial={{ height: 0, opacity: 0 }}
                                      animate={{ height: 'auto', opacity: 1 }}
                                      exit={{ height: 0, opacity: 0 }}
                                      transition={{
                                        duration: 0.18,
                                        ease: 'easeOut',
                                      }}
                                      className="overflow-hidden pl-3"
                                    >
                                      <div className="mt-0.5 space-y-0.5 border-l border-neutral-200 pl-2 dark:border-neutral-800">
                                        {db.tables.length === 0 &&
                                        db.views.length === 0 ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openCreateTableModal(
                                                conn.id,
                                                conn.name,
                                                db.name,
                                              )
                                            }
                                            className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1a1a1a] dark:hover:text-white"
                                          >
                                            <Plus className="h-3 w-3" />
                                            <span>Tambah tabel pertama</span>
                                          </button>
                                        ) : null}

                                        {db.tables.map((tbl) => {
                                          const nodeId = `${db.id}::${tbl.name}`
                                          const isSelected =
                                            selectedNodeId === nodeId
                                          const label = `${conn.name} / ${db.name} / ${tbl.name}`

                                          return (
                                            <div
                                              key={nodeId}
                                              className={`group flex items-center justify-between gap-1 rounded-md px-1.5 py-0.5 transition ${
                                                isSelected
                                                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                                                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-[#1a1a1a] dark:hover:text-white'
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleSelectObject(
                                                    nodeId,
                                                    label,
                                                    conn.id,
                                                    tbl.name,
                                                    db.name,
                                                  )
                                                }
                                                {...getItemProps({
                                                  kind: 'table',
                                                  id: nodeId,
                                                  name: tbl.name,
                                                  label,
                                                  engineKind: toEngineKind(
                                                    conn.engine,
                                                  ),
                                                  connectionId: conn.id,
                                                  databaseName: db.name,
                                                  tableName: tbl.name,
                                                })}
                                                className={`flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-xs ${
                                                  isSelected ? 'font-medium' : ''
                                                }`}
                                              >
                                                <Table2 className="h-3.5 w-3.5 shrink-0" />
                                                <span className="truncate">
                                                  {tbl.name}
                                                </span>
                                              </button>

                                              <button
                                                type="button"
                                                aria-label={`Aksi tabel ${tbl.name}`}
                                                onClick={(e) =>
                                                  openMenuAtButton(e, {
                                                    kind: 'table',
                                                    id: nodeId,
                                                    name: tbl.name,
                                                    label,
                                                    engineKind: toEngineKind(
                                                      conn.engine,
                                                    ),
                                                    connectionId: conn.id,
                                                    databaseName: db.name,
                                                    tableName: tbl.name,
                                                  })
                                                }
                                                className={`shrink-0 rounded p-0.5 transition ${
                                                  isSelected
                                                    ? 'text-neutral-300 hover:bg-white/15 hover:text-white dark:text-neutral-600 dark:hover:bg-black/10 dark:hover:text-neutral-950'
                                                    : 'text-neutral-400 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-white'
                                                }`}
                                              >
                                                <MoreVertical className="h-3.5 w-3.5" />
                                              </button>
                                            </div>
                                          )
                                        })}

                                        {db.views.map((view) => {
                                          const nodeId = `${db.id}::${view.name}`
                                          const isSelected =
                                            selectedNodeId === nodeId
                                          const label = `${conn.name} / ${db.name} / ${view.name}`

                                          return (
                                            <div
                                              key={nodeId}
                                              className={`group flex items-center justify-between gap-1 rounded-md px-1.5 py-0.5 transition ${
                                                isSelected
                                                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                                                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-[#1a1a1a] dark:hover:text-white'
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleSelectObject(
                                                    nodeId,
                                                    label,
                                                    conn.id,
                                                    view.name,
                                                    db.name,
                                                  )
                                                }
                                                {...getItemProps({
                                                  kind: 'view',
                                                  id: nodeId,
                                                  name: view.name,
                                                  label,
                                                  engineKind: toEngineKind(
                                                    conn.engine,
                                                  ),
                                                  connectionId: conn.id,
                                                  databaseName: db.name,
                                                  tableName: view.name,
                                                })}
                                                className={`flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-xs ${
                                                  isSelected ? 'font-medium' : ''
                                                }`}
                                              >
                                                <Eye className="h-3.5 w-3.5 shrink-0" />
                                                <span className="truncate">
                                                  {view.name}
                                                </span>
                                              </button>

                                              <div className="flex shrink-0 items-center gap-1">
                                                <span
                                                  className={`text-[10px] ${
                                                    isSelected
                                                      ? 'text-neutral-300 dark:text-neutral-600'
                                                      : 'text-neutral-400 dark:text-neutral-500'
                                                  }`}
                                                >
                                                  view
                                                </span>
                                                <button
                                                  type="button"
                                                  aria-label={`Aksi view ${view.name}`}
                                                  onClick={(e) =>
                                                    openMenuAtButton(e, {
                                                      kind: 'view',
                                                      id: nodeId,
                                                      name: view.name,
                                                      label,
                                                      engineKind: toEngineKind(
                                                        conn.engine,
                                                      ),
                                                      connectionId: conn.id,
                                                      databaseName: db.name,
                                                      tableName: view.name,
                                                    })
                                                  }
                                                  className={`rounded p-0.5 transition ${
                                                    isSelected
                                                      ? 'text-neutral-300 hover:bg-white/15 hover:text-white dark:text-neutral-600 dark:hover:bg-black/10 dark:hover:text-neutral-950'
                                                      : 'text-neutral-400 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-white'
                                                  }`}
                                                >
                                                  <MoreVertical className="h-3.5 w-3.5" />
                                                </button>
                                              </div>
                                            </div>
                                          )
                                        })}
                                      </div>
                                    </motion.div>
                                  ) : null}
                                </AnimatePresence>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })
        )}
      </div>

      {/* Footer status */}
      <div className="truncate border-t border-neutral-200 px-3.5 py-2.5 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
        Klik ⋮ atau tekan tahan node untuk aksi cepat
      </div>

      <CustomContextMenu
        open={Boolean(contextTarget)}
        x={contextTarget?.x ?? 0}
        y={contextTarget?.y ?? 0}
        title={contextTarget?.label}
        items={contextMenuItems}
        onClose={() => setContextTarget(null)}
      />

      {/* Modal Tambah Tabel Baru */}
      <CustomModal
        open={Boolean(createTableTarget)}
        onClose={() => setCreateTableTarget(null)}
        title={`Tambah Tabel Baru (${createTableTarget?.databaseName ?? 'main'})`}
        description={`Membuat tabel baru di koneksi ${createTableTarget?.connectionName ?? ''}.`}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreateTableSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Nama Tabel
            </label>
            <input
              type="text"
              required
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="misal: users atau produk"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Daftar Kolom
              </span>
              <button
                type="button"
                onClick={() =>
                  setNewTableColumns((prev) => [
                    ...prev,
                    {
                      id: `col-${Date.now()}`,
                      name: '',
                      type: 'TEXT',
                      primaryKey: false,
                      autoIncrement: false,
                      nullable: true,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <Plus className="h-3 w-3" />
                Kolom
              </button>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {newTableColumns.map((col, idx) => (
                <div
                  key={col.id}
                  className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-[#161616]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      required
                      value={col.name}
                      onChange={(e) =>
                        setNewTableColumns((prev) =>
                          prev.map((item) =>
                            item.id === col.id
                              ? { ...item, name: e.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder={`kolom_${idx + 1}`}
                      className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#121212] dark:text-white dark:focus:border-white"
                    />

                    <CustomSelect
                      value={col.type}
                      onChange={(val) =>
                        setNewTableColumns((prev) =>
                          prev.map((item) =>
                            item.id === col.id ? { ...item, type: val } : item,
                          ),
                        )
                      }
                      options={COLUMN_TYPE_OPTIONS}
                      className="w-32"
                    />

                    {newTableColumns.length > 1 ? (
                      <button
                        type="button"
                        aria-label="Hapus kolom"
                        onClick={() =>
                          setNewTableColumns((prev) =>
                            prev.filter((item) => item.id !== col.id),
                          )
                        }
                        className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <CustomCheckbox
                      checked={col.primaryKey}
                      onChange={(checked) =>
                        setNewTableColumns((prev) =>
                          prev.map((item) =>
                            item.id === col.id
                              ? {
                                  ...item,
                                  primaryKey: checked,
                                  nullable: checked ? false : item.nullable,
                                }
                              : item,
                          ),
                        )
                      }
                      label="Primary Key"
                    />
                    {col.primaryKey && col.type === 'INTEGER' ? (
                      <CustomCheckbox
                        checked={col.autoIncrement}
                        onChange={(checked) =>
                          setNewTableColumns((prev) =>
                            prev.map((item) =>
                              item.id === col.id
                                ? { ...item, autoIncrement: checked }
                                : item,
                            ),
                          )
                        }
                        label="Auto Increment"
                      />
                    ) : null}
                    {!col.primaryKey ? (
                      <CustomCheckbox
                        checked={!col.nullable}
                        onChange={(checked) =>
                          setNewTableColumns((prev) =>
                            prev.map((item) =>
                              item.id === col.id
                                ? { ...item, nullable: !checked }
                                : item,
                            ),
                          )
                        }
                        label="NOT NULL"
                      />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setCreateTableTarget(null)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creatingTable}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {creatingTable ? 'Membuat...' : 'Buat Tabel'}
            </button>
          </div>
        </form>
      </CustomModal>

      {/* Konfirmasi Hapus Tabel */}
      <ConfirmDialog
        open={Boolean(dropTableTarget)}
        onClose={() => setDropTableTarget(null)}
        onConfirm={() => void handleConfirmDropTable()}
        title={dropTableTarget?.kind === 'view' ? 'Hapus View' : 'Hapus Tabel'}
        description={`Yakin ingin menghapus "${dropTableTarget?.tableName ?? ''}" beserta seluruh datanya secara permanen?`}
        confirmLabel="Ya, Hapus"
      />
    </div>
  )
}

interface DatabaseSidebarProps {
  open: boolean
  isDesktop: boolean
  onClose: () => void
}

export function DatabaseSidebar({
  open,
  isDesktop,
  onClose,
}: DatabaseSidebarProps) {
  const leftWidth = useSidebarStore((state) => state.leftWidth)
  const setLeftWidth = useSidebarStore((state) => state.setLeftWidth)
  const pushToast = useToastStore((state) => state.pushToast)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)
  const hitLimitRef = useRef<'min' | 'max' | null>(null)
  const [resizing, setResizing] = useState(false)

  if (isDesktop) {
    return (
      <motion.aside
        initial={false}
        animate={{
          width: open ? leftWidth : 0,
          opacity: open ? 1 : 0,
        }}
        transition={
          resizing
            ? { duration: 0 }
            : { type: 'spring', stiffness: 320, damping: 32 }
        }
        aria-hidden={!open}
        className={`relative shrink-0 overflow-hidden bg-white dark:bg-[#111111] ${
          open ? 'border-r border-neutral-200 dark:border-neutral-800' : ''
        }`}
      >
        <DatabaseSidebarContent
          isDesktop={true}
          widthPx={leftWidth}
          onCloseMobile={onClose}
        />

        {open ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Ubah lebar sidebar database"
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.setPointerCapture(e.pointerId)
              dragRef.current = { startX: e.clientX, startWidth: leftWidth }
              hitLimitRef.current = null
              setResizing(true)
            }}
            onPointerMove={(e) => {
              if (!dragRef.current) return
              const rawWidth =
                dragRef.current.startWidth +
                (e.clientX - dragRef.current.startX)
              if (rawWidth <= 220) {
                if (hitLimitRef.current !== 'min') {
                  hitLimitRef.current = 'min'
                  pushToast({
                    title: 'Lebar sidebar database sudah minimal (220px)',
                    variant: 'info',
                  })
                }
              } else if (rawWidth >= 420) {
                if (hitLimitRef.current !== 'max') {
                  hitLimitRef.current = 'max'
                  pushToast({
                    title: 'Lebar sidebar database sudah maksimal (420px)',
                    variant: 'info',
                  })
                }
              } else {
                hitLimitRef.current = null
              }
              setLeftWidth(rawWidth)
            }}
            onPointerUp={() => {
              dragRef.current = null
              hitLimitRef.current = null
              setResizing(false)
            }}
            onPointerCancel={() => {
              dragRef.current = null
              hitLimitRef.current = null
              setResizing(false)
            }}
            className="absolute top-0 right-0 z-20 h-full w-1.5 cursor-col-resize bg-transparent transition hover:bg-neutral-400/40 dark:hover:bg-neutral-500/40"
          />
        ) : null}
      </motion.aside>
    )
  }

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 h-full border-r border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#111111]"
          >
            <DatabaseSidebarContent
              isDesktop={false}
              widthPx={leftWidth}
              onCloseMobile={onClose}
            />
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  )
}
