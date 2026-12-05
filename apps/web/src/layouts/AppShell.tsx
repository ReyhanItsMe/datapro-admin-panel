import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeftRight,
  Columns2,
  FolderTree,
  GripHorizontal,
  GripVertical,
  Keyboard,
  LayoutGrid,
  Monitor,
  PanelLeft,
  PanelRight,
  Rows2,
  Search,
  Square,
  TableProperties,
  Terminal,
  X,
} from 'lucide-react'
import { useIsEmbeddedPane } from '../components/common/SplitPaneContext'
import { SPLIT_PAGE_OPTIONS } from '../components/common/splitPageOptions'
import { SplitPanePageRenderer } from '../components/common/SplitPanePageRenderer'
import { SplitPagePickerModal } from '../components/dialogs/SplitPagePickerModal'
import { TopHeader } from '../components/header/TopHeader'
import {
  CustomContextMenu,
  type ContextMenuItem,
} from '../components/navigation/CustomContextMenu'
import { DatabaseSidebar } from '../components/sidebar/DatabaseSidebar'
import { FeatureSidebar } from '../components/sidebar/FeatureSidebar'
import { useIsDesktop } from '../hooks/useIsDesktop'
import { isSelectableElement } from '../hooks/useLongPressContext'
import { ROUTES, type AppRoutePath } from '../router/routes'
import { useCommandPaletteStore } from '../stores/commandPaletteStore'
import { useSidebarStore } from '../stores/sidebarStore'
import { useSplitViewStore } from '../stores/splitViewStore'
import { useThemeStore } from '../stores/themeStore'
import { useToastStore } from '../stores/toastStore'

const MIN_SPLIT_WIDTH_PX = 340
const MIN_SPLIT_HEIGHT_PX = 220
const SPLIT_DIVIDER_GAP_PX = 14

function getSplitRatioBounds(
  mode: 'horizontal' | 'vertical',
  containerSize: number,
) {
  const targetMinPx =
    mode === 'horizontal' ? MIN_SPLIT_WIDTH_PX : MIN_SPLIT_HEIGHT_PX
  if (containerSize <= 0) {
    return { minRatio: 0.25, maxRatio: 0.75, minPanePx: targetMinPx }
  }
  const usable = Math.max(1, containerSize - SPLIT_DIVIDER_GAP_PX)
  const effectiveMinPx = Math.min(targetMinPx, Math.floor(usable * 0.45))
  const minRatio = Math.max(0.2, Math.min(0.48, effectiveMinPx / usable))
  return {
    minRatio,
    maxRatio: 1 - minRatio,
    minPanePx: Math.round(effectiveMinPx),
  }
}

interface AppShellProps {
  title: string
  children: ReactNode
}

function isCustomHandledZone(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('[data-context-zone="custom"]'))
}

export function AppShell({ title, children }: AppShellProps) {
  const isEmbedded = useIsEmbeddedPane()

  // When rendered inside Split Pane 2, render only the page content
  if (isEmbedded) {
    return <div className="min-w-0 space-y-5 overflow-x-hidden p-4 sm:p-5">{children}</div>
  }

  return <PrimaryAppShell title={title}>{children}</PrimaryAppShell>
}

function PrimaryAppShell({ title, children }: AppShellProps) {
  const navigate = useNavigate()
  const currentPathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const isDesktop = useIsDesktop()
  const leftOpen = useSidebarStore((state) => state.leftOpen)
  const rightOpen = useSidebarStore((state) => state.rightOpen)
  const toggleLeft = useSidebarStore((state) => state.toggleLeft)
  const toggleRight = useSidebarStore((state) => state.toggleRight)
  const setLeftOpen = useSidebarStore((state) => state.setLeftOpen)
  const setRightOpen = useSidebarStore((state) => state.setRightOpen)
  const closeAll = useSidebarStore((state) => state.closeAll)
  const syncViewportDefaults = useSidebarStore(
    (state) => state.syncViewportDefaults,
  )
  const setPaletteOpen = useCommandPaletteStore((state) => state.setOpen)
  const setShortcutsOpen = useCommandPaletteStore(
    (state) => state.setShortcutsOpen,
  )
  const cyclePreference = useThemeStore((state) => state.cyclePreference)
  const pushToast = useToastStore((state) => state.pushToast)

  const splitMode = useSplitViewStore((state) => state.mode)
  const activePane = useSplitViewStore((state) => state.activePane)
  const secondaryRoute = useSplitViewStore((state) => state.secondaryRoute)
  const splitRatio = useSplitViewStore((state) => state.ratio)
  const setSplitMode = useSplitViewStore((state) => state.setMode)
  const setActivePane = useSplitViewStore((state) => state.setActivePane)
  const setSecondaryRoute = useSplitViewStore(
    (state) => state.setSecondaryRoute,
  )
  const setSplitRatio = useSplitViewStore((state) => state.setRatio)
  const setPickerOpen = useSplitViewStore((state) => state.setPickerOpen)
  const closeSplit = useSplitViewStore((state) => state.closeSplit)

  const [workspaceMenu, setWorkspaceMenu] = useState<{
    x: number
    y: number
  } | null>(null)
  const [isSplittingDrag, setIsSplittingDrag] = useState(false)
  const [splitContainerSize, setSplitContainerSize] = useState(0)

  const splitContainerRef = useRef<HTMLDivElement>(null)
  const splitHitLimitRef = useRef<'min' | 'max' | null>(null)
  const touchStateRef = useRef<{
    timerId: number | null
    startX: number
    startY: number
    triggeredAt: number
  }>({
    timerId: null,
    startX: 0,
    startY: 0,
    triggeredAt: 0,
  })

  useEffect(() => {
    syncViewportDefaults(isDesktop)
    if (!isDesktop) {
      setPickerOpen(false)
    }
  }, [isDesktop, syncViewportDefaults, setPickerOpen])

  const showMobileBackdrop = !isDesktop && (leftOpen || rightOpen)
  const isSplit = isDesktop && splitMode !== 'single'

  useEffect(() => {
    const el = splitContainerRef.current
    if (!isSplit || !el) return

    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      setSplitContainerSize(
        splitMode === 'horizontal' ? rect.width : rect.height,
      )
    }
    updateSize()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [isSplit, splitMode])

  useEffect(() => {
    const refState = touchStateRef.current
    return () => {
      if (refState.timerId !== null) {
        window.clearTimeout(refState.timerId)
      }
    }
  }, [])

  const clearTouchTimer = () => {
    if (touchStateRef.current.timerId !== null) {
      window.clearTimeout(touchStateRef.current.timerId)
      touchStateRef.current.timerId = null
    }
  }

  const secondaryOption =
    SPLIT_PAGE_OPTIONS.find((opt) => opt.value === secondaryRoute) ??
    SPLIT_PAGE_OPTIONS[4]
  const SecondaryIcon = secondaryOption.icon

  const handleOpenPageInActiveTarget = (route: AppRoutePath) => {
    if (isSplit && activePane === 2) {
      setSecondaryRoute(route)
    } else {
      void navigate({ to: route })
    }
  }

  const handleSwapPanes = () => {
    const prevPrimary = (
      SPLIT_PAGE_OPTIONS.some((opt) => opt.value === currentPathname)
        ? currentPathname
        : ROUTES.HOME
    ) as AppRoutePath
    const targetPrimary = secondaryRoute
    setSecondaryRoute(prevPrimary)
    void navigate({ to: targetPrimary })
  }

  const splitBounds =
    splitMode === 'horizontal' || splitMode === 'vertical'
      ? getSplitRatioBounds(splitMode, splitContainerSize)
      : { minRatio: 0.25, maxRatio: 0.75, minPanePx: MIN_SPLIT_WIDTH_PX }

  const clampedSplitRatio = Math.min(
    splitBounds.maxRatio,
    Math.max(splitBounds.minRatio, splitRatio),
  )

  const handleDividerPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    splitHitLimitRef.current = null
    setIsSplittingDrag(true)
  }

  const handleDividerPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!isSplittingDrag || !splitContainerRef.current) return
    if (splitMode !== 'horizontal' && splitMode !== 'vertical') return

    const rect = splitContainerRef.current.getBoundingClientRect()
    const containerSize =
      splitMode === 'horizontal' ? rect.width : rect.height
    if (containerSize <= 0) return

    const bounds = getSplitRatioBounds(splitMode, containerSize)
    const rawRatio =
      splitMode === 'horizontal'
        ? (event.clientX - rect.left) / rect.width
        : (event.clientY - rect.top) / rect.height

    if (rawRatio <= bounds.minRatio) {
      if (splitHitLimitRef.current !== 'min') {
        splitHitLimitRef.current = 'min'
        pushToast({
          title:
            splitMode === 'horizontal'
              ? `Panel 1 sudah minimal (${bounds.minPanePx}px) · Panel 2 maksimal`
              : `Panel 1 sudah minimal (${bounds.minPanePx}px) · Panel 2 maksimal`,
          variant: 'info',
        })
      }
      setSplitRatio(bounds.minRatio)
      return
    }

    if (rawRatio >= bounds.maxRatio) {
      if (splitHitLimitRef.current !== 'max') {
        splitHitLimitRef.current = 'max'
        pushToast({
          title:
            splitMode === 'horizontal'
              ? `Panel 1 sudah maksimal · Panel 2 minimal (${bounds.minPanePx}px)`
              : `Panel 1 sudah maksimal · Panel 2 minimal (${bounds.minPanePx}px)`,
          variant: 'info',
        })
      }
      setSplitRatio(bounds.maxRatio)
      return
    }

    splitHitLimitRef.current = null
    setSplitRatio(rawRatio)
  }

  const handleDividerPointerUp = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!isSplittingDrag) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    splitHitLimitRef.current = null
    setIsSplittingDrag(false)
  }

  const workspaceMenuItems: ContextMenuItem[] = [
    {
      id: 'ws-cmd',
      label: 'Command Palette',
      icon: Search,
      shortcut: 'Ctrl+K',
      onSelect: () => setPaletteOpen(true),
    },
    ...(isSplit
      ? [
          {
            id: 'ws-pick-pane-page',
            label: `Pilih Halaman (Panel ${activePane})`,
            icon: LayoutGrid,
            dividerBefore: true,
            onSelect: () => setPickerOpen(true),
          },
          {
            id: 'ws-swap-pane',
            label: 'Tukar Posisi Panel 1 ↔ 2',
            icon: ArrowLeftRight,
            onSelect: handleSwapPanes,
          },
        ]
      : []),
    ...(isDesktop
      ? [
          {
            id: 'ws-split-h',
            label: 'Split Layar: Kiri & Kanan',
            icon: Columns2,
            dividerBefore: !isSplit,
            onSelect: () => setSplitMode('horizontal'),
          },
          {
            id: 'ws-split-v',
            label: 'Split Layar: Atas & Bawah',
            icon: Rows2,
            onSelect: () => setSplitMode('vertical'),
          },
          ...(isSplit
            ? [
                {
                  id: 'ws-split-close',
                  label: 'Tutup Split (1 Layar)',
                  icon: Square,
                  onSelect: () => closeSplit(),
                },
              ]
            : []),
        ]
      : []),
    {
      id: 'ws-query',
      label: 'Query Workspace',
      icon: Terminal,
      dividerBefore: true,
      onSelect: () => handleOpenPageInActiveTarget(ROUTES.QUERY_WORKSPACE),
    },
    {
      id: 'ws-data',
      label: 'Data Browser',
      icon: TableProperties,
      onSelect: () => handleOpenPageInActiveTarget(ROUTES.DATA_BROWSER),
    },
    {
      id: 'ws-explorer',
      label: 'Database Explorer',
      icon: FolderTree,
      onSelect: () => handleOpenPageInActiveTarget(ROUTES.EXPLORER),
    },
    {
      id: 'ws-left',
      label: leftOpen ? 'Tutup Sidebar Kiri' : 'Buka Sidebar Kiri',
      icon: PanelLeft,
      dividerBefore: true,
      onSelect: () => toggleLeft(isDesktop),
    },
    {
      id: 'ws-right',
      label: rightOpen ? 'Tutup Sidebar Kanan' : 'Buka Sidebar Kanan',
      icon: PanelRight,
      onSelect: () => toggleRight(isDesktop),
    },
    {
      id: 'ws-theme',
      label: 'Ganti Tema (Device/Gelap/Terang)',
      icon: Monitor,
      dividerBefore: true,
      onSelect: () => cyclePreference(),
    },
    {
      id: 'ws-shortcuts',
      label: 'Pintasan Keyboard',
      icon: Keyboard,
      shortcut: '?',
      onSelect: () => setShortcutsOpen(true),
    },
  ]

  const pane1Focused = activePane === 1
  const pane2Focused = activePane === 2

  return (
    <div
      onPointerDown={(event) => {
        if (event.pointerType !== 'touch') return
        if (
          isSelectableElement(event.target) ||
          isCustomHandledZone(event.target)
        ) {
          return
        }
        clearTouchTimer()
        const startX = event.clientX
        const startY = event.clientY
        touchStateRef.current.startX = startX
        touchStateRef.current.startY = startY
        touchStateRef.current.timerId = window.setTimeout(() => {
          touchStateRef.current.timerId = null
          touchStateRef.current.triggeredAt = Date.now()
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(12)
          }
          setWorkspaceMenu({ x: startX, y: startY })
        }, 440)
      }}
      onPointerMove={(event) => {
        if (event.pointerType !== 'touch') return
        if (touchStateRef.current.timerId === null) return
        if (
          Math.hypot(
            event.clientX - touchStateRef.current.startX,
            event.clientY - touchStateRef.current.startY,
          ) > 10
        ) {
          clearTouchTimer()
        }
      }}
      onPointerUp={(event) => {
        if (event.pointerType === 'touch') {
          clearTouchTimer()
        }
      }}
      onPointerCancel={clearTouchTimer}
      onClickCapture={(event) => {
        if (Date.now() - touchStateRef.current.triggeredAt < 500) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
      onContextMenu={(event) => {
        if (
          isSelectableElement(event.target) ||
          isCustomHandledZone(event.target)
        ) {
          return
        }
        event.preventDefault()
        if (Date.now() - touchStateRef.current.triggeredAt < 650) {
          return
        }
        setWorkspaceMenu({ x: event.clientX, y: event.clientY })
      }}
      className={`relative flex w-full bg-neutral-100 text-neutral-950 transition-colors dark:bg-[#0a0a0a] dark:text-neutral-100 ${
        isSplit
          ? 'h-svh overflow-hidden'
          : 'min-h-svh lg:h-svh lg:overflow-hidden'
      }`}
    >
      {/* Backdrop mobile saja agar halaman tidak terdorong/terpengaruh */}
      <AnimatePresence>
        {showMobileBackdrop ? (
          <motion.button
            key="mobile-backdrop"
            type="button"
            aria-label="Tutup navigasi"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeAll}
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden"
          />
        ) : null}
      </AnimatePresence>

      {/* Sidebar Kiri: Database Tree (ala phpMyAdmin) */}
      <DatabaseSidebar
        open={leftOpen}
        isDesktop={isDesktop}
        onClose={() => setLeftOpen(false)}
      />

      {/* Area Konten Tengah */}
      <div
        className={`flex min-w-0 flex-1 flex-col overflow-x-hidden ${
          isSplit ? 'h-svh overflow-hidden' : 'lg:h-svh lg:overflow-y-auto'
        }`}
      >
        <TopHeader
          title={title}
          leftOpen={leftOpen}
          rightOpen={rightOpen}
          onToggleLeft={() => toggleLeft(isDesktop)}
          onToggleRight={() => toggleRight(isDesktop)}
        />

        {!isSplit ? (
          <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 space-y-6 overflow-x-hidden px-4 py-6 sm:px-6">
            {children}
          </main>
        ) : (
          <div
            ref={splitContainerRef}
            className={`flex min-h-0 flex-1 overflow-hidden bg-neutral-200/75 p-1.5 sm:p-2 dark:bg-[#050505] ${
              splitMode === 'horizontal' ? 'flex-row' : 'flex-col'
            }`}
          >
            {/* Pane 1 (Primary Route) — MT Manager Focus */}
            <section
              onPointerDownCapture={() => {
                if (activePane !== 1) setActivePane(1)
              }}
              style={{
                flexBasis: `calc(${clampedSplitRatio * 100}% - 6px)`,
                minWidth:
                  splitMode === 'horizontal'
                    ? `${splitBounds.minPanePx}px`
                    : undefined,
                minHeight:
                  splitMode === 'vertical'
                    ? `${splitBounds.minPanePx}px`
                    : undefined,
              }}
              className={`relative flex min-h-0 min-w-0 shrink-0 grow-0 flex-col overflow-hidden rounded-xl border bg-neutral-100 transition-all duration-200 dark:bg-[#0a0a0a] ${
                pane1Focused
                  ? 'z-20 border-neutral-950 shadow-[0_10px_32px_rgba(0,0,0,0.28)] dark:border-white dark:shadow-[0_0_30px_rgba(255,255,255,0.24)]'
                  : 'z-0 border-neutral-200/80 opacity-75 hover:opacity-95 dark:border-neutral-800/80'
              }`}
            >
              <div
                className={`flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4 ${
                  pane1Focused
                    ? 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#141414]'
                    : 'border-neutral-200/80 bg-neutral-50/90 dark:border-neutral-800/80 dark:bg-[#0f0f0f]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      pane1Focused
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border border-neutral-300 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400'
                    }`}
                  >
                    PANEL 1
                  </span>
                  <span className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                    {title}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePane(1)
                      setPickerOpen(true)
                    }}
                    title="Pilih halaman untuk Panel 1"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#1a1a1a] dark:text-neutral-200 dark:hover:bg-neutral-800"
                  >
                    <LayoutGrid className="h-3 w-3" />
                    <span>Pilih Halaman</span>
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="space-y-5 p-4 sm:p-5">{children}</div>
              </div>
            </section>

            {/* Draggable Split Divider */}
            <div
              role="separator"
              aria-orientation={
                splitMode === 'horizontal' ? 'vertical' : 'horizontal'
              }
              aria-label="Ubah proporsi split screen"
              onPointerDown={handleDividerPointerDown}
              onPointerMove={handleDividerPointerMove}
              onPointerUp={handleDividerPointerUp}
              onPointerCancel={handleDividerPointerUp}
              onDoubleClick={() => setSplitRatio(0.5)}
              title="Seret untuk mengatur ukuran panel (klik ganda untuk reset 50:50)"
              className={`group relative z-10 flex shrink-0 touch-none items-center justify-center rounded-md transition select-none ${
                splitMode === 'horizontal'
                  ? 'mx-0.5 w-2.5 cursor-col-resize'
                  : 'my-0.5 h-2.5 cursor-row-resize'
              } ${
                isSplittingDrag
                  ? 'bg-neutral-400/70 dark:bg-neutral-600/70'
                  : 'hover:bg-neutral-300/80 dark:hover:bg-neutral-800/80'
              }`}
            >
              {splitMode === 'horizontal' ? (
                <GripVertical className="h-3.5 w-3.5 text-neutral-500 group-hover:text-neutral-900 dark:text-neutral-400 dark:group-hover:text-white" />
              ) : (
                <GripHorizontal className="h-3.5 w-3.5 text-neutral-500 group-hover:text-neutral-900 dark:text-neutral-400 dark:group-hover:text-white" />
              )}
            </div>

            {/* Pane 2 (Secondary Page) — MT Manager Focus */}
            <section
              onPointerDownCapture={() => {
                if (activePane !== 2) setActivePane(2)
              }}
              style={{
                minWidth:
                  splitMode === 'horizontal'
                    ? `${splitBounds.minPanePx}px`
                    : undefined,
                minHeight:
                  splitMode === 'vertical'
                    ? `${splitBounds.minPanePx}px`
                    : undefined,
              }}
              className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-neutral-100 transition-all duration-200 dark:bg-[#0a0a0a] ${
                pane2Focused
                  ? 'z-20 border-neutral-950 shadow-[0_10px_32px_rgba(0,0,0,0.28)] dark:border-white dark:shadow-[0_0_30px_rgba(255,255,255,0.24)]'
                  : 'z-0 border-neutral-200/80 opacity-75 hover:opacity-95 dark:border-neutral-800/80'
              }`}
            >
              <div
                className={`flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4 ${
                  pane2Focused
                    ? 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#141414]'
                    : 'border-neutral-200/80 bg-neutral-50/90 dark:border-neutral-800/80 dark:bg-[#0f0f0f]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      pane2Focused
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border border-neutral-300 text-neutral-500 dark:border-neutral-700 dark:text-neutral-400'
                    }`}
                  >
                    PANEL 2
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-neutral-900 dark:text-white">
                    {SecondaryIcon ? (
                      <SecondaryIcon className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
                    ) : null}
                    <span className="truncate">{secondaryOption.label}</span>
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePane(2)
                      setPickerOpen(true)
                    }}
                    title="Pilih halaman untuk Panel 2"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#1a1a1a] dark:text-neutral-200 dark:hover:bg-neutral-800"
                  >
                    <LayoutGrid className="h-3 w-3" />
                    <span>Pilih Halaman</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSwapPanes}
                    title="Tukar posisi Panel 1 & Panel 2"
                    aria-label="Tukar posisi panel"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSplitMode(
                        splitMode === 'horizontal' ? 'vertical' : 'horizontal',
                      )
                    }
                    title={
                      splitMode === 'horizontal'
                        ? 'Ubah ke Atas & Bawah'
                        : 'Ubah ke Kiri & Kanan'
                    }
                    aria-label="Ubah orientasi split"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                  >
                    {splitMode === 'horizontal' ? (
                      <Rows2 className="h-3.5 w-3.5" />
                    ) : (
                      <Columns2 className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={closeSplit}
                    title="Tutup Split Screen"
                    aria-label="Tutup Split Screen"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                <SplitPanePageRenderer route={secondaryRoute} />
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Sidebar Kanan: Pemilih Fitur / Halaman */}
      <FeatureSidebar
        open={rightOpen}
        isDesktop={isDesktop}
        onClose={() => setRightOpen(false)}
      />

      <CustomContextMenu
        open={Boolean(workspaceMenu)}
        x={workspaceMenu?.x ?? 0}
        y={workspaceMenu?.y ?? 0}
        title={
          isSplit
            ? `DataPro · Panel ${activePane} Aktif`
            : `DataPro · ${title}`
        }
        items={workspaceMenuItems}
        onClose={() => setWorkspaceMenu(null)}
      />

      <SplitPagePickerModal />
    </div>
  )
}
