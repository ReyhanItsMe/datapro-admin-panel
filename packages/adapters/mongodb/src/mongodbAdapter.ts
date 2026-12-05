import type {
  ConnectionConfig,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseColumnMeta,
  DatabaseEngineId,
  DatabaseIndexMeta,
  DatabaseTableEntry,
  QueryCellValue,
  QueryExecuteOptions,
  QueryResult,
  TableMetadata,
} from '@datapro/contracts'
import { MongoClient, ObjectId, type MongoClientOptions } from 'mongodb'

const SYSTEM_DATABASES = new Set(['admin', 'local', 'config'])

export interface MongoCollectionLike {
  find(filter?: Record<string, unknown>): {
    sort(sort: Record<string, 1 | -1>): {
      limit(limit: number): { toArray(): Promise<Array<Record<string, unknown>>> }
    }
    limit(limit: number): { toArray(): Promise<Array<Record<string, unknown>>> }
  }
  aggregate(pipeline: Array<Record<string, unknown>>): {
    limit(limit: number): { toArray(): Promise<Array<Record<string, unknown>>> }
  }
  insertOne(doc: Record<string, unknown>): Promise<{ insertedId?: unknown }>
  insertMany(
    docs: Array<Record<string, unknown>>,
  ): Promise<{ insertedCount?: number }>
  updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<{ modifiedCount?: number }>
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<{ modifiedCount?: number }>
  deleteOne(filter: Record<string, unknown>): Promise<{ deletedCount?: number }>
  deleteMany(
    filter: Record<string, unknown>,
  ): Promise<{ deletedCount?: number }>
  countDocuments(filter?: Record<string, unknown>): Promise<number>
  indexes(): Promise<Array<Record<string, unknown>>>
  drop(): Promise<boolean>
}

export interface MongoDbLike {
  command(cmd: Record<string, unknown>): Promise<Record<string, unknown>>
  listCollections(): {
    toArray(): Promise<Array<{ name: string; type?: string }>>
  }
  createCollection(name: string): Promise<unknown>
  collection(name: string): MongoCollectionLike
  admin(): {
    listDatabases(): Promise<{
      databases: Array<{ name: string; sizeOnDisk?: number }>
    }>
  }
}

export interface MongoClientLike {
  connect(): Promise<unknown>
  close(): Promise<void>
  db(name?: string): MongoDbLike
}

export interface MongoDriver {
  createClient(uri: string, options: MongoClientOptions): MongoClientLike
}

export interface MongoAdapterOptions {
  driver?: MongoDriver
}

interface ActiveMongoSession {
  config: ConnectionConfig
  client: MongoClientLike
}

function normalizeMongoValue(val: unknown): QueryCellValue {
  if (val === null || val === undefined) return null
  if (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  ) {
    return val
  }
  if (val instanceof Date) {
    return val.toISOString()
  }
  if (val instanceof ObjectId) {
    return val.toHexString()
  }
  if (typeof val === 'bigint') {
    const asNum = Number(val)
    return Number.isSafeInteger(asNum) ? asNum : val.toString()
  }
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
    return `<BINARY ${val.byteLength} bytes>`
  }
  if (typeof val === 'object') {
    const maybeOid = val as { toHexString?: () => string }
    if (typeof maybeOid.toHexString === 'function') {
      return maybeOid.toHexString()
    }
    try {
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  }
  return String(val)
}

function inferFieldType(val: unknown): string {
  if (val === null || val === undefined) return 'NULL'
  if (val instanceof ObjectId) return 'OBJECTID'
  if (val instanceof Date) return 'DATE'
  if (Array.isArray(val)) return 'ARRAY'
  if (typeof val === 'boolean') return 'BOOLEAN'
  if (typeof val === 'number') return Number.isInteger(val) ? 'INT' : 'DOUBLE'
  if (typeof val === 'object') return 'DOCUMENT'
  return 'STRING'
}

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  return fallback
}

function documentsToQueryResult(
  docs: Array<Record<string, unknown>>,
  durationMs: number,
  truncated = false,
): QueryResult {
  const colSet = new Set<string>()
  for (const doc of docs) {
    for (const key of Object.keys(doc)) {
      colSet.add(key)
    }
  }
  const columns = Array.from(colSet)
  const rows = docs.map((doc) => {
    const mapped: Record<string, QueryCellValue> = {}
    for (const col of columns) {
      mapped[col] = normalizeMongoValue(doc[col])
    }
    return mapped
  })
  return {
    columns,
    rows,
    rowCount: rows.length,
    durationMs,
    truncated,
  }
}

function normalizeIdFilter(
  filter: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...filter }
  if (typeof next._id === 'string' && ObjectId.isValid(next._id)) {
    next._id = new ObjectId(next._id)
  }
  return next
}

export function buildMongoUri(config: ConnectionConfig): {
  uri: string
  options: MongoClientOptions
} {
  const rawHost = (config.host || '127.0.0.1').trim()
  const options: MongoClientOptions = {
    serverSelectionTimeoutMS: 8_000,
    connectTimeoutMS: 8_000,
  }

  if (config.ssl) {
    options.tls = true
    if (config.sslOptions?.rejectUnauthorized === false) {
      options.tlsAllowInvalidCertificates = true
    }
    if (config.sslOptions?.ca) {
      options.ca = config.sslOptions.ca
    }
    if (config.sslOptions?.cert && config.sslOptions?.key) {
      options.cert = config.sslOptions.cert
      options.key = config.sslOptions.key
    }
  }

  if (
    rawHost.startsWith('mongodb://') ||
    rawHost.startsWith('mongodb+srv://')
  ) {
    return { uri: rawHost, options }
  }

  const isSrv = rawHost.endsWith('.mongodb.net')
  const auth =
    config.username && config.username.trim().length > 0
      ? config.password
        ? `${encodeURIComponent(config.username)}:${encodeURIComponent(config.password)}@`
        : `${encodeURIComponent(config.username)}@`
      : ''

  const dbPath = config.database ? `/${encodeURIComponent(config.database)}` : ''
  const authSource =
    config.username && config.username.trim().length > 0
      ? '?authSource=admin'
      : ''

  if (isSrv) {
    return {
      uri: `mongodb+srv://${auth}${rawHost}${dbPath}${authSource}`,
      options,
    }
  }

  const port = config.port > 0 ? config.port : 27017
  return {
    uri: `mongodb://${auth}${rawHost}:${port}${dbPath}${authSource}`,
    options,
  }
}

export class MongoAdapter implements DatabaseAdapter {
  readonly engine: DatabaseEngineId = 'mongodb'
  private readonly driver: MongoDriver
  private readonly sessions = new Map<string, ActiveMongoSession>()

  constructor(options: MongoAdapterOptions = {}) {
    this.driver = options.driver ?? {
      createClient: (uri, opts) =>
        new MongoClient(uri, opts) as unknown as MongoClientLike,
    }
  }

  private getSession(connectionId: string): ActiveMongoSession {
    const session = this.sessions.get(connectionId)
    if (!session) {
      throw new Error(`Koneksi "${connectionId}" belum terhubung.`)
    }
    return session
  }

  private resolveDb(session: ActiveMongoSession, database?: string) {
    const dbName = database?.trim() || session.config.database || 'test'
    return {
      dbName,
      db: session.client.db(dbName),
    }
  }

  async testConnection(config: ConnectionConfig): Promise<ConnectionTestResult> {
    const startedAt = performance.now()
    const { uri, options } = buildMongoUri(config)
    const client = this.driver.createClient(uri, options)
    try {
      await client.connect()
      const db = client.db(config.database || 'admin')
      await db.command({ ping: 1 })
      let serverVersion: string | undefined
      try {
        const info = await db.command({ buildInfo: 1 })
        if (typeof info.version === 'string') {
          serverVersion = `MongoDB ${info.version}`
        }
      } catch {
        // ignore limited permissions on buildInfo
      }
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt))
      return {
        ok: true,
        latencyMs,
        serverVersion,
        message: serverVersion
          ? `Terhubung ke ${serverVersion} (${latencyMs} ms)`
          : `Koneksi MongoDB berhasil (${latencyMs} ms)`,
      }
    } catch (error) {
      return {
        ok: false,
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
        message: extractErrorMessage(error, 'Gagal terhubung ke MongoDB.'),
      }
    } finally {
      await client.close().catch(() => undefined)
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    await this.disconnect(config.id)
    const { uri, options } = buildMongoUri(config)
    const client = this.driver.createClient(uri, options)
    try {
      await client.connect()
      await client.db(config.database || 'admin').command({ ping: 1 })
      this.sessions.set(config.id, { config, client })
    } catch (error) {
      await client.close().catch(() => undefined)
      throw new Error(
        extractErrorMessage(error, 'Gagal terhubung ke server MongoDB.'),
        { cause: error },
      )
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const existing = this.sessions.get(connectionId)
    if (existing) {
      await existing.client.close().catch(() => undefined)
      this.sessions.delete(connectionId)
    }
  }

  isConnected(connectionId: string): boolean {
    return this.sessions.has(connectionId)
  }

  async listDatabases(connectionId: string): Promise<string[]> {
    const session = this.getSession(connectionId)
    try {
      const res = await session.client.db('admin').admin().listDatabases()
      const all = res.databases.map((d) => d.name)
      const userDbs = all.filter((name) => !SYSTEM_DATABASES.has(name))
      const list = userDbs.length > 0 ? userDbs : all
      if (session.config.database && !list.includes(session.config.database)) {
        list.unshift(session.config.database)
      }
      return list
    } catch {
      return [session.config.database || 'test']
    }
  }

  async listTables(
    connectionId: string,
    database?: string,
  ): Promise<DatabaseTableEntry[]> {
    const session = this.getSession(connectionId)
    const { db } = this.resolveDb(session, database)
    const collections = await db.listCollections().toArray()
    return collections
      .filter((c) => !c.name.startsWith('system.'))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({
        name: c.name,
        type: c.type === 'view' ? 'view' : 'table',
      }))
  }

  async getTableMetadata(
    connectionId: string,
    table: string,
    database?: string,
  ): Promise<TableMetadata> {
    const session = this.getSession(connectionId)
    const { db, dbName } = this.resolveDb(session, database)
    const coll = db.collection(table)

    const sampleDocs = await coll.find({}).limit(25).toArray()
    const fieldTypes = new Map<string, Set<string>>()
    for (const doc of sampleDocs) {
      for (const [k, v] of Object.entries(doc)) {
        const set = fieldTypes.get(k) ?? new Set<string>()
        set.add(inferFieldType(v))
        fieldTypes.set(k, set)
      }
    }

    const columns: DatabaseColumnMeta[] = Array.from(fieldTypes.entries()).map(
      ([name, types]) => ({
        name,
        dataType: Array.from(types).join(' | '),
        nullable: name !== '_id',
        defaultValue: name === '_id' ? 'ObjectId()' : 'NULL',
        key: name === '_id' ? 'PK' : undefined,
        comment: 'Inferred from sample documents',
      }),
    )

    let indexes: DatabaseIndexMeta[]
    try {
      const rawIndexes = await coll.indexes()
      indexes = rawIndexes.map((idx) => ({
        name: String(idx.name ?? 'index'),
        columns: Object.keys((idx.key as Record<string, unknown>) ?? {}).join(
          ', ',
        ),
        type: 'BTREE',
        unique: Boolean(idx.unique) || idx.name === '_id_',
      }))
    } catch {
      indexes = []
    }

    let rowCount: number
    let sizeLabel = '0 B'
    try {
      rowCount = await coll.countDocuments({})
    } catch {
      rowCount = sampleDocs.length
    }
    try {
      const stats = await db.command({ collStats: table })
      const bytes = Number(stats.size ?? stats.storageSize ?? 0)
      sizeLabel = formatBytesLabel(bytes)
      if (typeof stats.count === 'number') {
        rowCount = stats.count
      }
    } catch {
      // ignore collStats unsupported on some providers
    }

    return {
      connectionId,
      database: dbName,
      tableName: table,
      rowCount,
      sizeLabel,
      collation: 'BSON UTF-8',
      columns,
      indexes,
      foreignKeys: [],
    }
  }

  async executeQuery(
    connectionId: string,
    query: string,
    options?: QueryExecuteOptions,
  ): Promise<QueryResult> {
    const trimmed = query.trim()
    if (!trimmed) {
      throw new Error('Query MongoDB kosong.')
    }

    const session = this.getSession(connectionId)
    const { db } = this.resolveDb(session, options?.database)
    const maxLimit = Math.max(1, Math.min(options?.limit ?? 1000, 5000))
    const startedAt = performance.now()

    try {
      // 1. JSON MQL Command mode
      if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed) as {
          collection?: string
          action?: string
          filter?: Record<string, unknown>
          sort?: Record<string, 1 | -1>
          limit?: number
          pipeline?: Array<Record<string, unknown>>
          document?: Record<string, unknown>
          documents?: Array<Record<string, unknown>>
          update?: Record<string, unknown>
          command?: Record<string, unknown>
        }

        if (parsed.command) {
          const cmdRes = await db.command(parsed.command)
          return documentsToQueryResult(
            [cmdRes],
            Math.max(1, Math.round(performance.now() - startedAt)),
          )
        }

        if (!parsed.collection) {
          throw new Error('Field "collection" atau "command" wajib diisi pada query JSON MongoDB.')
        }

        const coll = db.collection(parsed.collection)
        const action = parsed.action ?? 'find'
        const filter = normalizeIdFilter(parsed.filter ?? {})

        if (action === 'find') {
          const effectiveLimit = Math.min(parsed.limit ?? maxLimit, maxLimit)
          const cursor = coll.find(filter)
          const docs = parsed.sort
            ? await cursor.sort(parsed.sort).limit(effectiveLimit).toArray()
            : await cursor.limit(effectiveLimit).toArray()
          return documentsToQueryResult(
            docs,
            Math.max(1, Math.round(performance.now() - startedAt)),
          )
        }

        if (action === 'aggregate') {
          const docs = await coll
            .aggregate(parsed.pipeline ?? [])
            .limit(maxLimit)
            .toArray()
          return documentsToQueryResult(
            docs,
            Math.max(1, Math.round(performance.now() - startedAt)),
          )
        }

        if (action === 'count') {
          const count = await coll.countDocuments(filter)
          return {
            columns: ['count'],
            rows: [{ count }],
            rowCount: 1,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        if (action === 'insertOne') {
          const res = await coll.insertOne(parsed.document ?? {})
          return {
            columns: ['insertedId'],
            rows: [{ insertedId: normalizeMongoValue(res.insertedId) }],
            rowCount: 1,
            affectedRows: 1,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        if (action === 'insertMany') {
          const docs = parsed.documents ?? []
          const res = await coll.insertMany(docs)
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows: res.insertedCount ?? docs.length,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        if (action === 'updateOne' || action === 'updateMany') {
          const updateDoc = parsed.update ?? {}
          const hasOperator = Object.keys(updateDoc).some((k) =>
            k.startsWith('$'),
          )
          const finalUpdate = hasOperator ? updateDoc : { $set: updateDoc }
          const res =
            action === 'updateOne'
              ? await coll.updateOne(filter, finalUpdate)
              : await coll.updateMany(filter, finalUpdate)
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows: res.modifiedCount ?? 0,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        if (action === 'deleteOne' || action === 'deleteMany') {
          const res =
            action === 'deleteOne'
              ? await coll.deleteOne(filter)
              : await coll.deleteMany(filter)
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows: res.deletedCount ?? 0,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        if (action === 'createCollection') {
          await db.createCollection(parsed.collection)
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows: 1,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        if (action === 'dropCollection') {
          await coll.drop()
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            affectedRows: 1,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }

        throw new Error(`Action MongoDB "${action}" tidak dikenali.`)
      }

      // 2. Basic SQL-like fallback (so UI Data Browser / Sidebar queries work out-of-the-box)
      const selectMatch = trimmed.match(
        /^SELECT\s+\*\s+FROM\s+[`"]?([a-zA-Z0-9_.-]+)[`"]?(?:\s+LIMIT\s+(\d+))?\s*;?$/i,
      )
      if (selectMatch?.[1]) {
        const collName = selectMatch[1]
        const reqLimit = selectMatch[2]
          ? Math.min(Number(selectMatch[2]), maxLimit)
          : maxLimit
        const docs = await db
          .collection(collName)
          .find({})
          .limit(reqLimit)
          .toArray()
        return documentsToQueryResult(
          docs,
          Math.max(1, Math.round(performance.now() - startedAt)),
        )
      }

      const dropMatch = trimmed.match(
        /^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?[`"]?([a-zA-Z0-9_.-]+)[`"]?\s*;?$/i,
      )
      if (dropMatch?.[1]) {
        await db.collection(dropMatch[1]).drop().catch(() => false)
        return {
          columns: [],
          rows: [],
          rowCount: 0,
          affectedRows: 1,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        }
      }

      const createMatch = trimmed.match(
        /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"]?([a-zA-Z0-9_.-]+)[`"]?/i,
      )
      if (createMatch?.[1]) {
        await db.createCollection(createMatch[1])
        return {
          columns: [],
          rows: [],
          rowCount: 0,
          affectedRows: 1,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        }
      }

      throw new Error(
        'Format query MongoDB harus berupa JSON MQL (mis. {"collection":"users","action":"find","limit":25}) atau SELECT * FROM <collection>.',
      )
    } catch (error) {
      throw new Error(
        extractErrorMessage(error, 'Gagal mengeksekusi query MongoDB.'),
        { cause: error },
      )
    }
  }
}
