import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronRight,
  Database,
  Eye,
  FolderClosed,
  FolderOpen,
  HardDrive,
  Search,
  Server,
  Table2,
  X,
} from 'lucide-react'
import {
  MOCK_DATABASE_TREE,
  type DbConnectionNode,
  type DbEngineType,
} from '../../features/database-explorer/mockDatabaseTree'
import { useSidebarStore } from '../../stores/sidebarStore'

function getEngineBadge(engine: DbEngineType): string {
  switch (engine) {
    case 'postgresql':
      return 'PG'
    case 'mysql':
      return 'MY'
    case 'mariadb':
      return 'MA'
    case 'sqlite':
      return 'SQ'
  }
}

function getEngineIcon(engine: DbEngineType) {
  if (engine === 'sqlite') {
    return HardDrive
  }
  return Server
}

interface DatabaseSidebarContentProps {
  isDesktop: boolean
  onCloseMobile: () => void
}

function DatabaseSidebarContent({
  isDesktop,
  onCloseMobile,
}: DatabaseSidebarContentProps) {
  const selectedNodeId = useSidebarStore((state) => state.selectedNodeId)
  const selectDatabaseNode = useSidebarStore(
    (state) => state.selectDatabaseNode,
  )

  const [filterText, setFilterText] = useState('')
  const [expandedConnections, setExpandedConnections] = useState<
    Record<string, boolean>
  >({
    'conn-pg': true,
    'conn-mysql': true,
    'conn-maria': false,
    'conn-sqlite': false,
  })
  const [expandedDatabases, setExpandedDatabases] = useState<
    Record<string, boolean>
  >({
    'pg-datapro_core': true,
    'mysql-ecommerce_id': false,
  })

  const normalizedFilter = filterText.trim().toLowerCase()

  const filteredTree = useMemo<DbConnectionNode[]>(() => {
    if (!normalizedFilter) {
      return MOCK_DATABASE_TREE
    }

    return MOCK_DATABASE_TREE.map((conn) => {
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
    }).filter((conn): conn is NonNullable<typeof conn> => conn !== null)
  }, [normalizedFilter])

  const toggleConnection = (connId: string) => {
    setExpandedConnections((prev) => ({
      ...prev,
      [connId]: !prev[connId],
    }))
  }

  const toggleDatabase = (dbId: string) => {
    setExpandedDatabases((prev) => ({
      ...prev,
      [dbId]: !prev[dbId],
    }))
  }

  const handleSelectObject = (id: string, label: string) => {
    selectDatabaseNode(id, label)
    if (!isDesktop) {
      onCloseMobile()
    }
  }

  return (
    <div className="flex h-full w-72 flex-col bg-white lg:w-[280px] dark:bg-[#111111]">
      {/* Sidebar Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-neutral-200 px-4 dark:border-neutral-800">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#181818] dark:text-white">
            <Database className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <p className="text-xs font-semibold tracking-tight text-neutral-950 dark:text-white">
              Database Explorer
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {MOCK_DATABASE_TREE.length} server aktif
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
            placeholder="Cari database atau tabel..."
            className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-1.5 pr-7 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-100 dark:placeholder:text-neutral-600 dark:focus:border-neutral-500"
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

      {/* phpMyAdmin-style Tree */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {filteredTree.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-neutral-400 dark:text-neutral-500">
            Tidak ada database atau tabel yang cocok.
          </p>
        ) : (
          filteredTree.map((conn) => {
            const isConnOpen = normalizedFilter
              ? true
              : Boolean(expandedConnections[conn.id])
            const EngineIcon = getEngineIcon(conn.engine)

            return (
              <div key={conn.id} className="select-none">
                <button
                  type="button"
                  onClick={() => toggleConnection(conn.id)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left transition hover:bg-neutral-100 dark:hover:bg-[#1a1a1a]"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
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
                  </span>

                  <span className="ml-2 inline-flex shrink-0 items-center gap-1.5">
                    <span className="rounded border border-neutral-200 px-1 py-0.5 text-[9px] font-semibold text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                      {getEngineBadge(conn.engine)}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        conn.status === 'online'
                          ? 'bg-neutral-900 dark:bg-white'
                          : 'bg-neutral-300 dark:bg-neutral-600'
                      }`}
                    />
                  </span>
                </button>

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
                        {conn.databases.map((db) => {
                          const isDbOpen = normalizedFilter
                            ? true
                            : Boolean(expandedDatabases[db.id])

                          return (
                            <div key={db.id}>
                              <button
                                type="button"
                                onClick={() => toggleDatabase(db.id)}
                                className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left transition hover:bg-neutral-100 dark:hover:bg-[#1a1a1a]"
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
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
                                </span>
                                <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                                  {db.tables.length + db.views.length}
                                </span>
                              </button>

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
                                      {db.tables.map((tbl) => {
                                        const isSelected =
                                          selectedNodeId === tbl.id
                                        return (
                                          <button
                                            key={tbl.id}
                                            type="button"
                                            onClick={() =>
                                              handleSelectObject(
                                                tbl.id,
                                                `${conn.name} / ${db.name} / ${tbl.name}`,
                                              )
                                            }
                                            className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs transition ${
                                              isSelected
                                                ? 'bg-neutral-950 font-medium text-white dark:bg-white dark:text-neutral-950'
                                                : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-[#1a1a1a] dark:hover:text-white'
                                            }`}
                                          >
                                            <span className="flex min-w-0 items-center gap-1.5">
                                              <Table2 className="h-3.5 w-3.5 shrink-0" />
                                              <span className="truncate">
                                                {tbl.name}
                                              </span>
                                            </span>
                                            {tbl.rows ? (
                                              <span
                                                className={`ml-2 text-[10px] ${
                                                  isSelected
                                                    ? 'text-neutral-300 dark:text-neutral-600'
                                                    : 'text-neutral-400 dark:text-neutral-500'
                                                }`}
                                              >
                                                {tbl.rows}
                                              </span>
                                            ) : null}
                                          </button>
                                        )
                                      })}

                                      {db.views.map((view) => {
                                        const isSelected =
                                          selectedNodeId === view.id
                                        return (
                                          <button
                                            key={view.id}
                                            type="button"
                                            onClick={() =>
                                              handleSelectObject(
                                                view.id,
                                                `${conn.name} / ${db.name} / ${view.name}`,
                                              )
                                            }
                                            className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs transition ${
                                              isSelected
                                                ? 'bg-neutral-950 font-medium text-white dark:bg-white dark:text-neutral-950'
                                                : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-[#1a1a1a] dark:hover:text-white'
                                            }`}
                                          >
                                            <span className="flex min-w-0 items-center gap-1.5">
                                              <Eye className="h-3.5 w-3.5 shrink-0" />
                                              <span className="truncate">
                                                {view.name}
                                              </span>
                                            </span>
                                            <span
                                              className={`ml-2 text-[10px] ${
                                                isSelected
                                                  ? 'text-neutral-300 dark:text-neutral-600'
                                                  : 'text-neutral-400 dark:text-neutral-500'
                                              }`}
                                            >
                                              view
                                            </span>
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </motion.div>
                                ) : null}
                              </AnimatePresence>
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

      {/* Footer status */}
      <div className="border-t border-neutral-200 px-3.5 py-2.5 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
        Dummy tree aktif · phpMyAdmin mode
      </div>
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
  if (isDesktop) {
    return (
      <motion.aside
        initial={false}
        animate={{
          width: open ? 280 : 0,
          opacity: open ? 1 : 0,
        }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        aria-hidden={!open}
        className={`shrink-0 overflow-hidden bg-white dark:bg-[#111111] ${
          open ? 'border-r border-neutral-200 dark:border-neutral-800' : ''
        }`}
      >
        <DatabaseSidebarContent isDesktop={true} onCloseMobile={onClose} />
      </motion.aside>
    )
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.aside
          key="mobile-left-sidebar"
          initial={{ x: '-100%' }}
          animate={{ x: 0 }}
          exit={{ x: '-100%' }}
          transition={{ type: 'spring', stiffness: 340, damping: 34 }}
          className="fixed inset-y-0 left-0 z-40 border-r border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#111111]"
        >
          <DatabaseSidebarContent isDesktop={false} onCloseMobile={onClose} />
        </motion.aside>
      ) : null}
    </AnimatePresence>
  )
}
