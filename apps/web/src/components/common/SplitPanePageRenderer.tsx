import { Suspense, lazy, type ComponentType } from 'react'
import { ROUTES, type AppRoutePath } from '../../router/routes'
import { SplitPaneEmbedContext } from './SplitPaneContext'

const LazyDashboardPage = lazy(() =>
  import('../../pages/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
)
const LazyConnectionsPage = lazy(() =>
  import('../../pages/connections/ConnectionsPage').then((m) => ({
    default: m.ConnectionsPage,
  })),
)
const LazyExplorerPage = lazy(() =>
  import('../../pages/explorer/ExplorerPage').then((m) => ({
    default: m.ExplorerPage,
  })),
)
const LazyQueryEditorPage = lazy(() =>
  import('../../pages/query-editor/QueryEditorPage').then((m) => ({
    default: m.QueryEditorPage,
  })),
)
const LazyDataBrowserPage = lazy(() =>
  import('../../pages/data-browser/DataBrowserPage').then((m) => ({
    default: m.DataBrowserPage,
  })),
)
const LazyTableEditorPage = lazy(() =>
  import('../../pages/table-editor/TableEditorPage').then((m) => ({
    default: m.TableEditorPage,
  })),
)
const LazySchemaDiffPage = lazy(() =>
  import('../../pages/schema-diff/SchemaDiffPage').then((m) => ({
    default: m.SchemaDiffPage,
  })),
)
const LazyStructurePage = lazy(() =>
  import('../../pages/structure/StructurePage').then((m) => ({
    default: m.StructurePage,
  })),
)
const LazyUsersPage = lazy(() =>
  import('../../pages/users/UsersPage').then((m) => ({
    default: m.UsersPage,
  })),
)
const LazyImportExportPage = lazy(() =>
  import('../../pages/import-export/ImportExportPage').then((m) => ({
    default: m.ImportExportPage,
  })),
)
const LazyBackupPage = lazy(() =>
  import('../../pages/backup/BackupPage').then((m) => ({
    default: m.BackupPage,
  })),
)
const LazyMonitoringPage = lazy(() =>
  import('../../pages/monitoring/MonitoringPage').then((m) => ({
    default: m.MonitoringPage,
  })),
)
const LazyPluginsPage = lazy(() =>
  import('../../pages/plugins/PluginsPage').then((m) => ({
    default: m.PluginsPage,
  })),
)
const LazySettingsPage = lazy(() =>
  import('../../pages/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)
const LazyAboutPage = lazy(() =>
  import('../../pages/about/AboutPage').then((m) => ({
    default: m.AboutPage,
  })),
)

const PAGE_REGISTRY: Partial<Record<AppRoutePath, ComponentType>> = {
  [ROUTES.HOME]: LazyDashboardPage,
  [ROUTES.CONNECTIONS]: LazyConnectionsPage,
  [ROUTES.EXPLORER]: LazyExplorerPage,
  [ROUTES.QUERY_WORKSPACE]: LazyQueryEditorPage,
  [ROUTES.DATA_BROWSER]: LazyDataBrowserPage,
  [ROUTES.TABLE_EDITOR]: LazyTableEditorPage,
  [ROUTES.SCHEMA_DIFF]: LazySchemaDiffPage,
  [ROUTES.STRUCTURE]: LazyStructurePage,
  [ROUTES.USERS]: LazyUsersPage,
  [ROUTES.IMPORT_EXPORT]: LazyImportExportPage,
  [ROUTES.BACKUP]: LazyBackupPage,
  [ROUTES.MONITORING]: LazyMonitoringPage,
  [ROUTES.PLUGINS]: LazyPluginsPage,
  [ROUTES.SETTINGS]: LazySettingsPage,
  [ROUTES.ABOUT]: LazyAboutPage,
}

interface SplitPanePageRendererProps {
  route: AppRoutePath
}

export function SplitPanePageRenderer({ route }: SplitPanePageRendererProps) {
  const PageComponent = PAGE_REGISTRY[route] ?? LazyDataBrowserPage

  return (
    <SplitPaneEmbedContext.Provider value={true}>
      <Suspense
        fallback={
          <div className="flex h-48 items-center justify-center text-xs text-neutral-500 dark:text-neutral-400">
            Memuat panel halaman...
          </div>
        }
      >
        <PageComponent />
      </Suspense>
    </SplitPaneEmbedContext.Provider>
  )
}
