import { createRoute, createRouter } from '@tanstack/react-router'
import { AboutPage } from '../pages/about/AboutPage'
import { BackupPage } from '../pages/backup/BackupPage'
import { ConnectionsPage } from '../pages/connections/ConnectionsPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { DataBrowserPage } from '../pages/data-browser/DataBrowserPage'
import { ExplorerPage } from '../pages/explorer/ExplorerPage'
import { ImportExportPage } from '../pages/import-export/ImportExportPage'
import { LoginPage } from '../pages/login/LoginPage'
import { MonitoringPage } from '../pages/monitoring/MonitoringPage'
import { PluginsPage } from '../pages/plugins/PluginsPage'
import { QueryEditorPage } from '../pages/query-editor/QueryEditorPage'
import { SettingsPage } from '../pages/settings/SettingsPage'
import { StructurePage } from '../pages/structure/StructurePage'
import { UsersPage } from '../pages/users/UsersPage'
import { rootRoute } from './root'
import { ROUTES } from './routes'

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.HOME,
  component: DashboardPage,
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.LOGIN,
  component: LoginPage,
})

const connectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.CONNECTIONS,
  component: ConnectionsPage,
})

const explorerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.EXPLORER,
  component: ExplorerPage,
})

const queryWorkspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.QUERY_WORKSPACE,
  component: QueryEditorPage,
})

const dataBrowserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.DATA_BROWSER,
  component: DataBrowserPage,
})

const structureRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.STRUCTURE,
  component: StructurePage,
})

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.USERS,
  component: UsersPage,
})

const importExportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.IMPORT_EXPORT,
  component: ImportExportPage,
})

const backupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.BACKUP,
  component: BackupPage,
})

const monitoringRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.MONITORING,
  component: MonitoringPage,
})

const pluginsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.PLUGINS,
  component: PluginsPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.SETTINGS,
  component: SettingsPage,
})

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.ABOUT,
  component: AboutPage,
})

export const routeTree = rootRoute.addChildren([
  homeRoute,
  loginRoute,
  connectionsRoute,
  explorerRoute,
  queryWorkspaceRoute,
  dataBrowserRoute,
  structureRoute,
  usersRoute,
  importExportRoute,
  backupRoute,
  monitoringRoute,
  pluginsRoute,
  settingsRoute,
  aboutRoute,
])

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
