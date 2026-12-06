import {
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router'
import { useAuthStore } from '../stores/authStore'
import { rootRoute } from './root'
import { ROUTES } from './routes'

async function requireAuthSession() {
  const authed = await useAuthStore.getState().syncSession()
  if (!authed) {
    throw redirect({ to: ROUTES.LOGIN })
  }
}

async function redirectIfAuthenticated() {
  const authed = await useAuthStore.getState().syncSession()
  if (authed) {
    throw redirect({ to: ROUTES.HOME })
  }
}

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.HOME,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/dashboard/DashboardPage'),
    'DashboardPage',
  ),
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.LOGIN,
  beforeLoad: redirectIfAuthenticated,
  component: lazyRouteComponent(
    () => import('../pages/login/LoginPage'),
    'LoginPage',
  ),
})

const connectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.CONNECTIONS,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/connections/ConnectionsPage'),
    'ConnectionsPage',
  ),
})

const explorerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.EXPLORER,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/explorer/ExplorerPage'),
    'ExplorerPage',
  ),
})

const queryWorkspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.QUERY_WORKSPACE,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/query-editor/QueryEditorPage'),
    'QueryEditorPage',
  ),
})

const dataBrowserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.DATA_BROWSER,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/data-browser/DataBrowserPage'),
    'DataBrowserPage',
  ),
})

const tableEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.TABLE_EDITOR,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/table-editor/TableEditorPage'),
    'TableEditorPage',
  ),
})

const schemaDiffRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.SCHEMA_DIFF,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/schema-diff/SchemaDiffPage'),
    'SchemaDiffPage',
  ),
})

const structureRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.STRUCTURE,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/structure/StructurePage'),
    'StructurePage',
  ),
})

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.USERS,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/users/UsersPage'),
    'UsersPage',
  ),
})

const importExportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.IMPORT_EXPORT,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/import-export/ImportExportPage'),
    'ImportExportPage',
  ),
})

const backupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.BACKUP,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/backup/BackupPage'),
    'BackupPage',
  ),
})

const monitoringRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.MONITORING,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/monitoring/MonitoringPage'),
    'MonitoringPage',
  ),
})

const pluginsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.PLUGINS,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/plugins/PluginsPage'),
    'PluginsPage',
  ),
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.SETTINGS,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/settings/SettingsPage'),
    'SettingsPage',
  ),
})

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: ROUTES.ABOUT,
  beforeLoad: requireAuthSession,
  component: lazyRouteComponent(
    () => import('../pages/about/AboutPage'),
    'AboutPage',
  ),
})

export const routeTree = rootRoute.addChildren([
  homeRoute,
  loginRoute,
  connectionsRoute,
  explorerRoute,
  queryWorkspaceRoute,
  dataBrowserRoute,
  tableEditorRoute,
  schemaDiffRoute,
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
