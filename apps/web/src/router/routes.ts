/**
 * Central route path registry for DataPro Admin Panel.
 * Base 14 pages mapped to PRD Section 6 plus 2 tool pages added in v0.25.0
 * (`/table-editor` dan `/schema-diff`).
 */
export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  CONNECTIONS: '/connections',
  EXPLORER: '/explorer',
  QUERY_WORKSPACE: '/query',
  DATA_BROWSER: '/data-browser',
  TABLE_EDITOR: '/table-editor',
  SCHEMA_DIFF: '/schema-diff',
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
