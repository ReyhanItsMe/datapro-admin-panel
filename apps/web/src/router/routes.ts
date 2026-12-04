/**
 * Central route path registry for DataPro Admin Panel.
 * All 14 pages mapped to PRD Section 6 and apps/web/src/pages/* directories.
 */
export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  CONNECTIONS: '/connections',
  EXPLORER: '/explorer',
  QUERY_WORKSPACE: '/query',
  DATA_BROWSER: '/data-browser',
  STRUCTURE: '/structure',
  USERS: '/users',
  IMPORT_EXPORT: '/import-export',
  BACKUP: '/backup',
  MONITORING: '/monitoring',
  PLUGINS: '/plugins',
  SETTINGS: '/settings',
  ABOUT: '/about',
} as const

export type AppRoutePath = (typeof ROUTES)[keyof typeof ROUTES]
