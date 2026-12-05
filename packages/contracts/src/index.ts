export type DatabaseEngineId =
  | 'postgresql'
  | 'mysql'
  | 'mariadb'
  | 'sqlite'
  | 'mongodb'
  | 'redis'

export type ConnectionGroupId = 'Local' | 'Development' | 'Production'

export interface SslOptionsConfig {
  ca?: string
  cert?: string
  key?: string
  rejectUnauthorized?: boolean
}

export interface ConnectionConfig {
  id: string
  name: string
  engine: DatabaseEngineId
  group: ConnectionGroupId
  host: string
  port: number
  database: string
  username: string
  password?: string
  filePath?: string
  ssl: boolean
  sslOptions?: SslOptionsConfig
}

export interface ConnectionTestResult {
  ok: boolean
  latencyMs: number
  serverVersion?: string
  message: string
}

export interface DatabaseTableEntry {
  name: string
  type: 'table' | 'view'
}

export interface DatabaseColumnMeta {
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string
  key?: 'PK' | 'FK' | 'UNI'
  comment: string
}

export interface DatabaseIndexMeta {
  name: string
  columns: string
  type: 'BTREE' | 'HASH' | 'FULLTEXT' | 'UNIQUE'
  unique: boolean
}

export interface DatabaseForeignKeyMeta {
  name: string
  column: string
  referencesTable: string
  referencesColumn: string
  onDelete: string
}

export interface TableMetadata {
  connectionId: string
  database: string
  tableName: string
  rowCount: number
  sizeLabel: string
  collation: string
  columns: DatabaseColumnMeta[]
  indexes: DatabaseIndexMeta[]
  foreignKeys: DatabaseForeignKeyMeta[]
}

export interface QueryExecuteOptions {
  database?: string
  limit?: number
  timeoutMs?: number
}

export type QueryCellValue = string | number | boolean | null

export interface QueryResult {
  columns: string[]
  rows: Array<Record<string, QueryCellValue>>
  rowCount: number
  durationMs: number
  truncated?: boolean
  affectedRows?: number
}

export interface DatabaseAdapter {
  readonly engine: DatabaseEngineId
  testConnection(config: ConnectionConfig): Promise<ConnectionTestResult>
  connect(config: ConnectionConfig): Promise<void>
  disconnect(connectionId: string): Promise<void>
  isConnected(connectionId: string): boolean
  listDatabases(connectionId: string): Promise<string[]>
  listTables(
    connectionId: string,
    database?: string,
  ): Promise<DatabaseTableEntry[]>
  getTableMetadata(
    connectionId: string,
    table: string,
    database?: string,
  ): Promise<TableMetadata>
  executeQuery(
    connectionId: string,
    query: string,
    options?: QueryExecuteOptions,
  ): Promise<QueryResult>
}
