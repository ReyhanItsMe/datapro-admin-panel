import { useNavigate, useRouterState } from '@tanstack/react-router'
import { ROUTES, type AppRoutePath } from '../../router/routes'
import { useSplitViewStore } from '../../stores/splitViewStore'
import { SPLIT_PAGE_OPTIONS } from '../common/splitPageOptions'
import { CustomModal } from './CustomModal'

export function SplitPagePickerModal() {
  const navigate = useNavigate()
  const currentPathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  const pickerOpen = useSplitViewStore((state) => state.pickerOpen)
  const setPickerOpen = useSplitViewStore((state) => state.setPickerOpen)
  const activePane = useSplitViewStore((state) => state.activePane)
  const setActivePane = useSplitViewStore((state) => state.setActivePane)
  const secondaryRoute = useSplitViewStore((state) => state.secondaryRoute)
  const setSecondaryRoute = useSplitViewStore(
    (state) => state.setSecondaryRoute,
  )

  const handlePickRoute = (route: AppRoutePath) => {
    if (activePane === 2) {
      setSecondaryRoute(route)
    } else {
      void navigate({ to: route })
    }
    setPickerOpen(false)
  }

  return (
    <CustomModal
      open={pickerOpen}
      onClose={() => setPickerOpen(false)}
      title={`Pilih Halaman untuk Panel ${activePane}`}
      description="Pilih target layar lalu ketuk halaman yang ingin dibuka."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Target Pane Switcher */}
        <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 p-2 dark:border-neutral-800 dark:bg-[#161616]">
          <span className="px-2 text-xs font-medium text-neutral-600 dark:text-neutral-300">
            Target Layar Aktif
          </span>
          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 dark:border-neutral-800 dark:bg-[#111111]">
            {([1, 2] as const).map((paneNum) => (
              <button
                key={paneNum}
                type="button"
                onClick={() => setActivePane(paneNum)}
                className={`rounded-md px-3 py-1 font-mono text-xs font-semibold transition ${
                  activePane === paneNum
                    ? 'bg-neutral-950 text-white shadow-xs dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                PANEL {paneNum}
              </button>
            ))}
          </div>
        </div>

        {/* Action Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {SPLIT_PAGE_OPTIONS.map((item) => {
            const Icon = item.icon
            const isInPane1 =
              currentPathname === item.value ||
              (currentPathname === '/' && item.value === ROUTES.HOME)
            const isInPane2 = secondaryRoute === item.value
            const isSelectedForActivePane =
              (activePane === 1 && isInPane1) || (activePane === 2 && isInPane2)

            return (
              <button
                key={item.value}
                type="button"
                onClick={() => handlePickRoute(item.value)}
                className={`flex flex-col justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  isSelectedForActivePane
                    ? 'border-neutral-950 bg-neutral-950 text-white shadow-sm dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 bg-white text-neutral-800 hover:border-neutral-400 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-[#151515] dark:text-neutral-200 dark:hover:border-neutral-600 dark:hover:bg-[#1c1c1c]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                  <div className="flex items-center gap-1">
                    {isInPane1 ? (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          isSelectedForActivePane
                            ? 'bg-neutral-800 text-white dark:bg-neutral-200 dark:text-neutral-950'
                            : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
                        }`}
                      >
                        P1
                      </span>
                    ) : null}
                    {isInPane2 ? (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          isSelectedForActivePane
                            ? 'bg-neutral-800 text-white dark:bg-neutral-200 dark:text-neutral-950'
                            : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
                        }`}
                      >
                        P2
                      </span>
                    ) : null}
                  </div>
                </div>
                <span className="truncate text-xs font-semibold">
                  {item.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </CustomModal>
  )
}
