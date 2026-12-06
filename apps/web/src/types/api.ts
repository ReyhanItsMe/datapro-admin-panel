export type DatabaseEngineId =
  | 'postgresql'
  | 'mysql'
  | 'mariadb'
  | 'sqlite'
  | 'mongodb'
  | 'redis'

export interface ApiMeta {
  requestId?: string
  timestamp?: string
}

export interface ApiSuccessResponse<T> {
  success: true
  data: T
  meta?: ApiMeta
}

export interface ApiErrorPayload {
  success?: false
  code: string
  message: string
  details?: Record<string, unknown>
}

export interface SystemHealthDto {
  status: 'ok' | 'degraded'
  uptimeSeconds: number
  timestamp: string
}

export interface SystemInfoDto {
  name: string
  version: string
  environment: string
  host: string
  port: number
  supportedEngines: DatabaseEngineId[]
}

export interface AuthPolicyDto {
  allowNoPassword: boolean
  defaultUsername: string
  encryptedPassword: boolean
  blowfishConfigured: boolean
}

export interface AuthSessionDto {
  authenticated: boolean
  username: string
  displayName: string
  role: string
  csrfToken?: string
  authPolicy?: AuthPolicyDto
}

export interface LoginRequestDto {
  username: string
  password?: string
}

export interface ConnectionProfileDto {
  id: string
  name: string
  engine: DatabaseEngineId
  group: 'Local' | 'Development' | 'Production'
  host: string
  port: number
  database: string
  username: string
  filePath?: string
  ssl: boolean
  hasPassword?: boolean
  hasCustomSsl?: boolean
  sslRejectUnauthorized?: boolean
  sshEnabled?: boolean
  sshHost?: string
  sshPort?: number
  sshUsername?: string
  sshAuthMethod?: 'password' | 'privateKey'
  hasSshSecret?: boolean
  status: 'connected' | 'disconnected' | 'error'
  lastLatencyMs?: number
  lastTestedAt?: string
}

export interface CreateConnectionDto {
  name: string
  engine: DatabaseEngineId
  group: 'Local' | 'Development' | 'Production'
  host?: string
  port?: number
  database: string
  username?: string
  password?: string
  filePath?: string
  ssl?: boolean
  sslCa?: string
  sslCert?: string
  sslKey?: string
  sslRejectUnauthorized?: boolean
  sshEnabled?: boolean
  sshHost?: string
  sshPort?: number
  sshUsername?: string
  sshAuthMethod?: 'password' | 'privateKey'
  sshPassword?: string
  sshPrivateKey?: string
}

export interface FsBrowseEntryDto {
  name: string
  path: string
  displayPath: string
  kind: 'dir' | 'file'
  sizeBytes: number
  isSqlite: boolean
}

export interface FsQuickRootDto {
  label: string
  path: string
}

export interface FsBrowseResponseDto {
  currentDir: string
  parentDir: string | null
  quickRoots: FsQuickRootDto[]
  entries: FsBrowseEntryDto[]
}

export interface CreateSqliteFileRequestDto {
  dir?: string
  fileName: string
  withSampleData?: boolean
}

export interface CreateSqliteFileResponseDto {
  filePath: string
  displayPath: string
}

export interface ConnectionTestResultDto {
  ok: boolean
  latencyMs: number
  serverVersion?: string
  message: string
}

export interface DatabaseTreeItemDto {
  id: string
  name: string
  kind: 'table' | 'view' | 'collection' | 'key'
  rows?: string
}

export interface DatabaseTreeSchemaDto {
  id: string
  name: string
  tables: DatabaseTreeItemDto[]
  views: DatabaseTreeItemDto[]
}

export interface DatabaseTreeConnectionDto {
  id: string
  name: string
  engine: DatabaseEngineId
  host: string
  status: 'online' | 'idle'
  databases: DatabaseTreeSchemaDto[]
}

export interface ColumnMetaDto {
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string
  key?: 'PK' | 'FK' | 'UNI'
  comment: string
}

export interface IndexMetaDto {
  name: string
  columns: string
  type: 'BTREE' | 'HASH' | 'FULLTEXT' | 'UNIQUE'
  unique: boolean
}

export interface ForeignKeyMetaDto {
  name: string
  column: string
  referencesTable: string
  referencesColumn: string
  onDelete: string
}

export interface DatabaseTableEntryDto {
  name: string
  type: 'table' | 'view'
}

export interface TableMetadataDto {
  connectionId: string
  database: string
  tableName: string
  rowCount: number
  sizeLabel: string
  collation: string
  columns: ColumnMetaDto[]
  indexes: IndexMetaDto[]
  foreignKeys: ForeignKeyMetaDto[]
}

export interface QueryExecuteRequestDto {
  query: string
  database?: string
  limit?: number
  timeoutMs?: number
  queryId?: string
}

export interface QueryExecuteResultDto {
  columns: string[]
  rows: Array<Record<string, string | number | boolean | null>>
  rowCount: number
  durationMs: number
  truncated?: boolean
  affectedRows?: number
}

export interface QueryHistoryDto {
  id: string
  connectionId: string
  query: string
  durationMs: number
  rowCount: number
  executedAt: string
  ok: boolean
  errorMessage?: string
}

export interface ExportRequestDto {
  connectionId: string
  database?: string
  tables: string[]
  format: 'sql' | 'csv' | 'json' | 'tsv' | 'xml' | 'xlsx'
  includeSchema?: boolean
}

export interface ServerImportPreviewRequestDto {
  format: 'sql' | 'csv' | 'tsv' | 'json' | 'xlsx'
  tableName?: string
  sheetName?: string
  content?: string
  contentBase64?: string
}

export interface ServerImportPreviewResultDto {
  format: 'sql' | 'csv' | 'tsv' | 'json' | 'xlsx'
  rowCount: number
  columns: string[]
  previewRows: Array<Record<string, unknown>>
  sheets: string[]
  activeSheet: string
}

export interface ServerImportRequestDto {
  connectionId: string
  database?: string
  format: 'sql' | 'csv' | 'tsv' | 'json' | 'xlsx'
  tableName?: string
  sheetName?: string
  content?: string
  contentBase64?: string
}

export interface ServerImportResultDto {
  importedRows: number
  durationMs: number
}

export interface BackupSnapshotDto {
  id: string
  connectionId: string
  connectionName: string
  engine: DatabaseEngineId
  database: string
  scope: 'Full Database' | 'Selected Tables'
  tablesCount: number
  fileName: string
  sizeBytes: number
  checksumSha256: string
  createdAt: string
  verified: boolean
}

export interface MonitoringSessionEntryDto {
  connectionId: string
  connectionName: string
  engine: string
  sessionId: string
  user: string
  database: string
  state: string
  command: string
}

export interface MonitoringLogEntryDto {
  id: string
  level: 'info' | 'warn' | 'error'
  source: string
  message: string
  timestamp: string
}

export interface MonitoringDeviceInfoDto {
  hostname: string
  osType: string
  osRelease: string
  arch: string
  cpuModel: string
  cpuCores: number
  loadAvg: [number, number, number]
}

export interface MonitoringRuntimeInfoDto {
  nodeVersion: string
  v8Version: string
  pid: number
  heapUsedMb: number
  heapTotalMb: number
  externalMb: number
  rssMb: number
  uptimeSeconds: number
  platform: string
}

export interface MonitoringStorageInfoDto {
  storageDir: string
  storageUsedBytes: number
  backupsUsedBytes: number
  sqliteUsedBytes: number
  diskTotalBytes: number
  diskUsedBytes: number
  diskFreeBytes: number
  diskUsedPercent: number
}

export interface MonitoringSnapshotDto {
  cpuPercent: number
  memoryMb: number
  systemMemoryUsedMb: number
  systemMemoryTotalMb: number
  systemMemoryPercent: number
  activeSessions: number
  connectedConnections: number
  totalConnections: number
  uptimeSeconds: number
  platform: string
  nodeVersion: string
  sampledAt: string
  device: MonitoringDeviceInfoDto
  runtime: MonitoringRuntimeInfoDto
  storage: MonitoringStorageInfoDto
  sessions: MonitoringSessionEntryDto[]
  logs: MonitoringLogEntryDto[]
}

export interface CollationItemDto {
  name: string
  description: string
  isDefault: boolean
}

export interface CharsetCollationGroupDto {
  charset: string
  description: string
  collations: CollationItemDto[]
}

export interface ServerCollationInfoDto {
  connectionId: string
  connectionName: string
  engine: DatabaseEngineId
  host: string
  port: number
  serverVersion: string
  serverUser: string
  sslActive: boolean
  currentCharset: string
  currentCollation: string
  supported: boolean
  groups: CharsetCollationGroupDto[]
}

export interface QueryHistoryRecordDto {
  id: string
  connectionId: string
  connectionName: string
  engine: DatabaseEngineId
  database?: string
  sqlText: string
  durationMs: number
  rowCount: number
  executedAt: string
  ok: boolean
  errorMessage?: string
}

export type BackupScheduleInterval = 'hourly' | 'every6h' | 'daily' | 'weekly'

export interface BackupScheduleDto {
  id: string
  connectionId: string
  connectionName: string
  database: string
  scope: 'Full Database' | 'Selected Tables'
  tables?: string[]
  interval: BackupScheduleInterval
  enabled: boolean
  lastRunAt: string | null
  nextRunAt: string
  createdAt: string
}

export interface BackupCapabilitiesDto {
  mysqldump: boolean
  pg_dump: boolean
  mongodump: boolean
}

export interface RoutineEntryDto {
  name: string
  type: 'PROCEDURE' | 'FUNCTION'
  returnType: string
  definition: string
}

export interface TriggerEntryDto {
  name: string
  table: string
  timing: string
  event: string
  statement: string
}

export interface RoutinesAndTriggersDto {
  engine: DatabaseEngineId
  database: string
  supported: boolean
  routines: RoutineEntryDto[]
  triggers: TriggerEntryDto[]
}

export interface DatabaseEngineUserDto {
  username: string
  host: string
  roles: string[]
  isSuperuser: boolean
  canLogin: boolean
  authPlugin?: string
}

export interface ListDbUsersResultDto {
  connectionId: string
  engine: DatabaseEngineId
  supported: boolean
  message?: string
  users: DatabaseEngineUserDto[]
}

export interface PluginSecurityReportDto {
  safe: boolean
  codeHash: string
  scannedFiles: string[]
  criticalIssues: string[]
  warnings: string[]
}

export interface PluginManifestDto {
  id: string
  name: string
  version: string
  description: string
  permissions: string[]
  compatible: boolean
  enabled: boolean
  source: 'builtin' | 'official' | 'community' | 'custom'
  pluginDir?: string
  widget?: string
  tracksDir?: string
  entry?: {
    server?: string
    client?: string
  }
  trusted?: boolean
  trustedHash?: string
  integrityMismatch?: boolean
  security?: PluginSecurityReportDto
}

export interface MusicTrackDto {
  id: string
  filename: string
  title: string
  artist?: string
  album?: string
  durationSeconds?: number
  coverUrl?: string
  sizeBytes: number
  updatedAt: string
  streamUrl: string
}

export interface UnsupportedAudioFileDto {
  filename: string
  reason: string
}

export interface MusicTrackListDto {
  tracksDir: string
  tracks: MusicTrackDto[]
  unsupportedFiles?: UnsupportedAudioFileDto[]
}

export interface AppSettingsDto {
  displayName: string
  workspaceTitle: string
  theme: 'system' | 'dark' | 'light'
  queryTimeoutMs: number
  maxResultRows: number
  defaultPageSize: number
  confirmDestructiveSql: boolean
  showExecutionMetrics: boolean
  compactMode: boolean
  storagePath?: string
  serverHost?: string
  serverPort?: number
}

/* ---------- Table Editor, Saved Queries & Schema Diff (v0.25.0) ---------- */

export type TableCellValue = string | number | boolean | null

export interface TableColumnEntryDto {
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string
  comment: string
  key?: 'PK' | 'FK' | 'UNI'
  primaryKey: boolean
  indexed: boolean
  unique: boolean
}

export interface TableColumnsDto {
  connectionId: string
  database: string
  tableName: string
  columnCount: number
  primaryKey: string[]
  columns: TableColumnEntryDto[]
}

export interface TableRowsDto {
  connectionId: string
  database: string
  tableName: string
  page: number
  pageSize: number
  totalRows: number
  returnedRows: number
  columns: string[]
  rows: Array<Record<string, TableCellValue>>
  durationMs: number
  sql: string
}

export interface TableRowsQueryDto {
  database?: string
  page?: number
  pageSize?: number
  sortBy?: string
  sortDir?: 'asc' | 'desc'
  search?: string
}

export interface TableMutationResultDto {
  sql: string
  affectedRows: number
}

export type RowKeyDto = Record<string, TableCellValue>

export interface SavedQueryDto {
  id: string
  name: string
  sqlText: string
  connectionId?: string
  database?: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface SavedQueryInputDto {
  name: string
  sqlText: string
  connectionId?: string
  database?: string
  tags?: string[]
}

export interface SavedQueryRunResultDto extends QueryResultStateDto {
  savedQueryId: string
}

export interface QueryResultStateDto {
  columns: string[]
  rows: Array<Record<string, TableCellValue>>
  rowCount: number
  durationMs: number
  truncated?: boolean
  affectedRows?: number
}

export interface SchemaDiffColumnChangeDto {
  column: string
  before: {
    name: string
    dataType: string
    nullable: boolean
    defaultValue: string
    key?: 'PK' | 'FK' | 'UNI'
  }
  after: {
    name: string
    dataType: string
    nullable: boolean
    defaultValue: string
    key?: 'PK' | 'FK' | 'UNI'
  }
  fields: Array<'dataType' | 'nullable' | 'defaultValue' | 'key'>
}

export interface SchemaDiffTableRefDto {
  connectionId?: string
  table: string
  database?: string
}

export interface SchemaDiffDto {
  source: {
    connectionId: string
    connectionName: string
    database: string
    table: string
  }
  target: {
    connectionId: string
    connectionName: string
    database: string
    table: string
  }
  identical: boolean
  engine: {
    source: DatabaseEngineId
    target: DatabaseEngineId
    sameEngine: boolean
  }
  columns: {
    added: Array<{
      name: string
      dataType: string
      nullable: boolean
      defaultValue: string
      key?: 'PK' | 'FK' | 'UNI'
    }>
    removed: Array<{
      name: string
      dataType: string
      nullable: boolean
      defaultValue: string
      key?: 'PK' | 'FK' | 'UNI'
    }>
    changed: SchemaDiffColumnChangeDto[]
  }
  indexes: { onlyInSource: string[]; onlyInTarget: string[] }
  foreignKeys: { onlyInSource: string[]; onlyInTarget: string[] }
  ddlPreview: string[]
  notes: string[]
}
