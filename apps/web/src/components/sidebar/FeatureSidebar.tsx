import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import {
  Activity,
  Archive,
  ArrowLeftRight,
  Blocks,
  Columns3,
  FolderTree,
  GitCompareArrows,
  Info,
  LayoutGrid,
  LogOut,
  Monitor,
  Moon,
  Server,
  Settings,
  Shield,
  Sun,
  TableProperties,
  Table2,
  Terminal,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { ROUTES, type AppRoutePath } from '../../router/routes'
import { authService } from '../../services/dataproService'
import { useAuthStore } from '../../stores/authStore'
import { usePluginStore } from '../../stores/pluginStore'
import { useSidebarStore } from '../../stores/sidebarStore'
import { useSplitViewStore } from '../../stores/splitViewStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'
import { BrandLogo } from '../common/BrandLogo'

interface FeatureMenuItem {
  id: string
  label: string
  icon: LucideIcon
  to: AppRoutePath
  badge?: string
  badgeTitle?: string
}

const PRIMARY_FEATURES: FeatureMenuItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, to: ROUTES.HOME },
  {
    id: 'connections',
    label: 'Koneksi',
    icon: Server,
    to: ROUTES.CONNECTIONS,
  },
  {
    id: 'explorer',
    label: 'Database Explorer',
    icon: FolderTree,
    to: ROUTES.EXPLORER,
  },
  {
    id: 'query',
    label: 'Query Workspace',
    icon: Terminal,
    to: ROUTES.QUERY_WORKSPACE,
  },
  {
    id: 'data-browser',
    label: 'Data Browser',
    icon: TableProperties,
    to: ROUTES.DATA_BROWSER,
  },
  {
    id: 'structure',
    label: 'Structure Manager',
    icon: Columns3,
    to: ROUTES.STRUCTURE,
  },
  {
    id: 'table-editor',
    label: 'Table Editor',
    icon: Table2,
    to: ROUTES.TABLE_EDITOR,
    badge: 'NEW',
    badgeTitle: 'Editor baris & kolom tanpa menulis SQL',
  },
  {
    id: 'schema-diff',
    label: 'Schema Diff',
    icon: GitCompareArrows,
    to: ROUTES.SCHEMA_DIFF,
    badge: 'NEW',
    badgeTitle: 'Bandingkan struktur tabel antar koneksi',
  },
]

const ADMIN_FEATURES: FeatureMenuItem[] = [
  {
    id: 'users',
    label: 'Users & Permissions',
    icon: Shield,
    to: ROUTES.USERS,
  },
  {
    id: 'import-export',
    label: 'Import & Export',
    icon: ArrowLeftRight,
    to: ROUTES.IMPORT_EXPORT,
  },
  {
    id: 'backup',
    label: 'Backup & Restore',
    icon: Archive,
    to: ROUTES.BACKUP,
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    icon: Activity,
    to: ROUTES.MONITORING,
  },
  { id: 'plugins', label: 'Plugins', icon: Blocks, to: ROUTES.PLUGINS },
]

const SYSTEM_FEATURES: FeatureMenuItem[] = [
  { id: 'settings', label: 'Pengaturan', icon: Settings, to: ROUTES.SETTINGS },
  { id: 'about', label: 'Tentang DataPro', icon: Info, to: ROUTES.ABOUT },
]

interface FeatureSidebarContentProps {
  isDesktop: boolean
  widthPx: number
  onCloseMobile: () => void
}

function FeatureSidebarContent({
  isDesktop,
  widthPx,
  onCloseMobile,
}: FeatureSidebarContentProps) {
  const navigate = useNavigate()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const user = useAuthStore((state) => state.user)
  const signOut = useAuthStore((state) => state.signOut)
  const connections = useConnectionStore((state) => state.connections)
  const loadedConnections = useConnectionStore(
    (state) => state.loadedFromServer,
  )
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const plugins = usePluginStore((state) => state.plugins)
  const loadedPlugins = usePluginStore((state) => state.loaded)
  const loadPlugins = usePluginStore((state) => state.loadPlugins)
  const pushToast = useToastStore((state) => state.pushToast)

  useEffect(() => {
    if (!loadedConnections) {
      void loadConnections()
    }
    if (!loadedPlugins) {
      void loadPlugins()
    }
  }, [loadedConnections, loadConnections, loadedPlugins, loadPlugins])

  const connectedCount = connections.filter(
    (c) => c.status === 'connected',
  ).length
  const activePluginCount = plugins.filter((p) => p.enabled).length

  const dynamicPrimaryFeatures: FeatureMenuItem[] = PRIMARY_FEATURES.map(
    (item) =>
      item.id === 'connections'
        ? {
            ...item,
            badge: String(connections.length),
            badgeTitle: `${connectedCount} terhubung dari ${connections.length} koneksi`,
          }
        : item,
  )

  const dynamicAdminFeatures: FeatureMenuItem[] = ADMIN_FEATURES.map((item) =>
    item.id === 'plugins'
      ? {
          ...item,
          badge: plugins.length > 0 ? String(plugins.length) : undefined,
          badgeTitle: `${activePluginCount} aktif dari ${plugins.length} plugin`,
        }
      : item,
  )
  const splitMode = useSplitViewStore((state) => state.mode)
  const activePane = useSplitViewStore((state) => state.activePane)
  const setActivePane = useSplitViewStore((state) => state.setActivePane)
  const secondaryRoute = useSplitViewStore((state) => state.secondaryRoute)
  const setSecondaryRoute = useSplitViewStore(
    (state) => state.setSecondaryRoute,
  )
  const preference = useThemeStore((state) => state.preference)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const cyclePreference = useThemeStore((state) => state.cyclePreference)

  const themeIcon =
    preference === 'system' ? (
      <Monitor className="h-4 w-4" />
    ) : resolvedTheme === 'dark' ? (
      <Moon className="h-4 w-4" />
    ) : (
      <Sun className="h-4 w-4" />
    )

  const themeLabel =
    preference === 'system'
      ? `Device (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`
      : preference === 'dark'
        ? 'Mode Gelap'
        : 'Mode Terang'

  const isSplit = isDesktop && splitMode !== 'single'

  const handleNavigate = (
    event?: React.MouseEvent,
    targetRoute?: AppRoutePath,
  ) => {
    if (
      isSplit &&
      activePane === 2 &&
      targetRoute &&
      targetRoute !== ROUTES.LOGIN
    ) {
      event?.preventDefault()
      setSecondaryRoute(targetRoute)
    }
    if (!isDesktop) {
      onCloseMobile()
    }
  }

  const handleLogout = async () => {
    try {
      await authService.logout()
    } catch {
      // Ignore network/session errors during local logout cleanup
    }
    signOut()
    pushToast({
      title: 'Anda telah keluar dari sesi',
      variant: 'info',
    })
    if (!isDesktop) {
      onCloseMobile()
    }
    void navigate({ to: ROUTES.LOGIN })
  }

  const renderSection = (title: string, items: FeatureMenuItem[]) => (
    <div>
      <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase dark:text-neutral-500">
        {title}
      </p>
      <div className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon
          const isPane1Active = pathname === item.to
          const isPane2Active = isSplit && secondaryRoute === item.to
          const isTargetActive =
            isSplit && activePane === 2 ? isPane2Active : isPane1Active

          return (
            <Link
              key={item.id}
              to={item.to}
              onClick={(e) => handleNavigate(e, item.to)}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                isTargetActive
                  ? 'border-r-2 border-neutral-950 bg-neutral-100 text-neutral-950 dark:border-white dark:bg-[#1d1d1d] dark:text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-[#1a1a1a] dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              <span className="flex items-center gap-1">
                {isSplit && isPane1Active ? (
                  <span className="rounded bg-neutral-950 px-1 py-0.5 font-mono text-[9px] font-semibold text-white dark:bg-white dark:text-neutral-950">
                    P1
                  </span>
                ) : null}
                {isPane2Active ? (
                  <span className="rounded border border-neutral-300 px-1 py-0.5 font-mono text-[9px] font-semibold text-neutral-700 dark:border-neutral-700 dark:text-neutral-200">
                    P2
                  </span>
                ) : null}
                {item.badge !== undefined ? (
                  <span
                    title={item.badgeTitle}
                    className="rounded border border-neutral-200 px-1.5 py-0.5 font-mono text-[10px] dark:border-neutral-800"
                  >
                    {item.badge}
                  </span>
                ) : null}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )

  return (
    <div
      style={isDesktop ? { width: widthPx } : undefined}
      className="flex h-full w-72 flex-col bg-white dark:bg-[#111111]"
    >
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-neutral-200 px-4 dark:border-neutral-800">
        <Link
          to={ROUTES.HOME}
          onClick={() => handleNavigate()}
          className="flex items-center"
        >
          <BrandLogo variant="horizontal" />
        </Link>

        {!isDesktop ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu fitur"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Target Screen Indicator when Split Mode is active */}
      {isSplit ? (
        <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-800 dark:bg-[#161616]">
          <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
            Target Layar
          </span>
          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 dark:border-neutral-800 dark:bg-[#101010]">
            {([1, 2] as const).map((paneNum) => (
              <button
                key={paneNum}
                type="button"
                onClick={() => setActivePane(paneNum)}
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                  activePane === paneNum
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                P{paneNum}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Feature Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {renderSection('Fitur Utama', dynamicPrimaryFeatures)}
        {renderSection('Administrasi', dynamicAdminFeatures)}
        {renderSection('Sistem', SYSTEM_FEATURES)}
      </nav>

      {/* Footer Theme & Profile */}
      <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
        <button
          type="button"
          onClick={cyclePreference}
          className="mb-3 flex w-full items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#171717] dark:text-neutral-300 dark:hover:bg-[#1f1f1f]"
        >
          <span className="flex items-center gap-2">
            {themeIcon}
            <span>{themeLabel}</span>
          </span>
          <span className="text-[10px] text-neutral-400 uppercase">Ubah</span>
        </button>

        <div className="flex items-center justify-between gap-2 rounded-lg p-1.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-950 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950">
              {user.initials}
            </div>
            <div className="leading-tight">
              <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                {user.displayName}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {user.role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar ke halaman login"
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

interface FeatureSidebarProps {
  open: boolean
  isDesktop: boolean
  onClose: () => void
}

export function FeatureSidebar({
  open,
  isDesktop,
  onClose,
}: FeatureSidebarProps) {
  const rightWidth = useSidebarStore((state) => state.rightWidth)
  const setRightWidth = useSidebarStore((state) => state.setRightWidth)
  const pushToast = useToastStore((state) => state.pushToast)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)
  const hitLimitRef = useRef<'min' | 'max' | null>(null)
  const [resizing, setResizing] = useState(false)

  if (isDesktop) {
    return (
      <motion.aside
        initial={false}
        animate={{
          width: open ? rightWidth : 0,
          opacity: open ? 1 : 0,
        }}
        transition={
          resizing
            ? { duration: 0 }
            : { type: 'spring', stiffness: 320, damping: 32 }
        }
        aria-hidden={!open}
        className={`relative shrink-0 overflow-hidden bg-white dark:bg-[#111111] ${
          open ? 'border-l border-neutral-200 dark:border-neutral-800' : ''
        }`}
      >
        {open ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Ubah lebar sidebar fitur"
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.setPointerCapture(e.pointerId)
              dragRef.current = { startX: e.clientX, startWidth: rightWidth }
              hitLimitRef.current = null
              setResizing(true)
            }}
            onPointerMove={(e) => {
              if (!dragRef.current) return
              const rawWidth =
                dragRef.current.startWidth -
                (e.clientX - dragRef.current.startX)
              if (rawWidth <= 230) {
                if (hitLimitRef.current !== 'min') {
                  hitLimitRef.current = 'min'
                  pushToast({
                    title: 'Lebar sidebar fitur sudah minimal (230px)',
                    variant: 'info',
                  })
                }
              } else if (rawWidth >= 380) {
                if (hitLimitRef.current !== 'max') {
                  hitLimitRef.current = 'max'
                  pushToast({
                    title: 'Lebar sidebar fitur sudah maksimal (380px)',
                    variant: 'info',
                  })
                }
              } else {
                hitLimitRef.current = null
              }
              setRightWidth(rawWidth)
            }}
            onPointerUp={(e) => {
              if (!dragRef.current) return
              e.currentTarget.releasePointerCapture(e.pointerId)
              dragRef.current = null
              hitLimitRef.current = null
              setResizing(false)
            }}
            onDoubleClick={() => setRightWidth(272)}
            title="Seret untuk mengubah lebar sidebar (klik ganda untuk reset)"
            className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-col-resize touch-none transition hover:bg-neutral-400/50 dark:hover:bg-neutral-600/50"
          />
        ) : null}

        <FeatureSidebarContent
          isDesktop={true}
          widthPx={rightWidth}
          onCloseMobile={onClose}
        />
      </motion.aside>
    )
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.aside
          key="mobile-right-sidebar"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 340, damping: 34 }}
          className="fixed inset-y-0 right-0 z-40 border-l border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#111111]"
        >
          <FeatureSidebarContent
            isDesktop={false}
            widthPx={272}
            onCloseMobile={onClose}
          />
        </motion.aside>
      ) : null}
    </AnimatePresence>
  )
}
