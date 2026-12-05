import type {
  ConnectionConfig,
  ConnectionTestResult,
  DatabaseAdapter,
  DatabaseColumnMeta,
  DatabaseEngineId,
  DatabaseTableEntry,
  QueryCellValue,
  QueryExecuteOptions,
  QueryResult,
  TableMetadata,
} from '@datapro/contracts'
import { Redis, type RedisOptions } from 'ioredis'

export interface RedisClientLike {
  connect(): Promise<void>
  quit(): Promise<unknown>
  disconnect(): void
  ping(): Promise<string>
  select(index: number): Promise<unknown>
  dbsize(): Promise<number>
  info(section?: string): Promise<string>
  scan(
    cursor: string | number,
    ...args: Array<string | number>
  ): Promise<[string, string[]]>
  type(key: string): Promise<string>
  ttl(key: string): Promise<number>
  get(key: string): Promise<string | null>
  hgetall(key: string): Promise<Record<string, string>>
  lrange(key: string, start: number, stop: number): Promise<string[]>
  smembers(key: string): Promise<string[]>
  zrange(
    key: string,
    start: number,
    stop: number,
    withScores?: 'WITHSCORES',
  ): Promise<string[]>
  call(command: string, ...args: Array<string | number>): Promise<unknown>
}

export interface RedisDriver {
  createClient(options: RedisOptions): RedisClientLike
}

export interface RedisAdapterOptions {
  driver?: RedisDriver
}

interface ActiveRedisSession {
  config: ConnectionConfig
  client: RedisClientLike
}

export function parseRedisDbIndex(database?: string): number {
  if (!database) return 0
  const trimmed = database.trim().toLowerCase()
  const match = trimmed.match(/^(?:db)?(\d+)$/)
  if (!match?.[1]) return 0
  const parsed = Number(match[1])
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 15) return 0
  return parsed
}

export function buildRedisOptions(config: ConnectionConfig): RedisOptions {
  const opts: RedisOptions = {
    host: config.host || '127.0.0.1',
    port: config.port > 0 ? config.port : 6379,
    db: parseRedisDbIndex(config.database),
    lazyConnect: true,
    connectTimeout: 8_000,
    maxRetriesPerRequest: 1,
  }

  if (config.username && config.username.trim().length > 0) {
    opts.username = config.username.trim()
  }
  if (config.password && config.password.length > 0) {
    opts.password = config.password
  }
  if (config.ssl) {
    opts.tls = config.sslOptions
      ? {
          ...(config.sslOptions.rejectUnauthorized !== undefined
            ? { rejectUnauthorized: config.sslOptions.rejectUnauthorized }
            : {}),
          ...(config.sslOptions.ca ? { ca: config.sslOptions.ca } : {}),
          ...(config.sslOptions.cert ? { cert: config.sslOptions.cert } : {}),
          ...(config.sslOptions.key ? { key: config.sslOptions.key } : {}),
        }
      : {}
  }

  return opts
}

export function tokenizeRedisCommand(input: string): string[] {
  const tokens: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  let escaped = false

  for (const ch of input.trim()) {
    if (escaped) {
      current += ch
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (quote) {
      if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }

  if (current.length > 0) {
    tokens.push(current)
  }
  return tokens
}

function normalizeRedisResultValue(val: unknown): QueryCellValue {
  if (val === null || val === undefined) return null
  if (
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  ) {
    return val
  }
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
    return val.toString('utf8')
  }
  try {
    return JSON.stringify(val)
  } catch {
    return String(val)
  }
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  return fallback
}

export class RedisAdapter implements DatabaseAdapter {
  readonly engine: DatabaseEngineId = 'redis'
  private readonly driver: RedisDriver
  private readonly sessions = new Map<string, ActiveRedisSession>()

  constructor(options: RedisAdapterOptions = {}) {
    this.driver = options.driver ?? {
      createClient: (opts) =>
        new Redis(opts) as unknown as RedisClientLike,
    }
  }

  private getSession(connectionId: string): ActiveRedisSession {
    const session = this.sessions.get(connectionId)
    if (!session) {
      throw new Error(`Koneksi "${connectionId}" belum terhubung.`)
    }
    return session
  }

  private async ensureSelectedDb(
    session: ActiveRedisSession,
    database?: string,
  ): Promise<string> {
    const dbIndex = parseRedisDbIndex(database ?? session.config.database)
    await session.client.select(dbIndex).catch(() => undefined)
    return `db${dbIndex}`
  }

  private async readKeyPreview(
    client: RedisClientLike,
    key: string,
  ): Promise<{ key: string; type: string; ttl: number; value: string | null }> {
    const [type, ttl] = await Promise.all([
      client.type(key).catch(() => 'unknown'),
      client.ttl(key).catch(() => -1),
    ])

    let value: string | null
    try {
      if (type === 'string') {
        value = await client.get(key)
      } else if (type === 'hash') {
        value = JSON.stringify(await client.hgetall(key))
      } else if (type === 'list') {
        value = JSON.stringify(await client.lrange(key, 0, 50))
      } else if (type === 'set') {
        value = JSON.stringify(await client.smembers(key))
      } else if (type === 'zset') {
        value = JSON.stringify(await client.zrange(key, 0, 50, 'WITHSCORES'))
      } else {
        value = `<${type}>`
      }
    } catch {
      value = `<unreadable:${type}>`
    }

    return { key, type, ttl, value }
  }

  private async scanKeys(
    client: RedisClientLike,
    pattern: string,
    maxKeys: number,
  ): Promise<string[]> {
    const collected: string[] = []
    let cursor = '0'
    let rounds = 0

    do {
      const [nextCursor, batch] = await client.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        Math.min(200, maxKeys),
      )
      for (const key of batch) {
        if (!collected.includes(key)) {
          collected.push(key)
        }
        if (collected.length >= maxKeys) break
      }
      cursor = nextCursor
      rounds += 1
    } while (cursor !== '0' && collected.length < maxKeys && rounds < 20)

    return collected.sort()
  }

  async testConnection(config: ConnectionConfig): Promise<ConnectionTestResult> {
    const startedAt = performance.now()
    const client = this.driver.createClient(buildRedisOptions(config))
    try {
      await client.connect()
      await client.ping()
      let serverVersion: string | undefined
      try {
        const info = await client.info('server')
        const match = info.match(/redis_version:([^\r\n]+)/)
        if (match?.[1]) {
          serverVersion = `Redis ${match[1].trim()}`
        }
      } catch {
        // ignore restricted INFO
      }
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt))
      return {
        ok: true,
        latencyMs,
        serverVersion,
        message: serverVersion
          ? `Terhubung ke ${serverVersion} (${latencyMs} ms)`
          : `Koneksi Redis berhasil (${latencyMs} ms)`,
      }
    } catch (error) {
      return {
        ok: false,
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
        message: extractErrorMessage(error, 'Gagal terhubung ke Redis.'),
      }
    } finally {
      await client.quit().catch(() => client.disconnect())
    }
  }

  async connect(config: ConnectionConfig): Promise<void> {
    await this.disconnect(config.id)
    const client = this.driver.createClient(buildRedisOptions(config))
    try {
      await client.connect()
      await client.ping()
      this.sessions.set(config.id, { config, client })
    } catch (error) {
      await client.quit().catch(() => client.disconnect())
      throw new Error(
        extractErrorMessage(error, 'Gagal terhubung ke server Redis.'),
        { cause: error },
      )
    }
  }

  async disconnect(connectionId: string): Promise<void> {
    const existing = this.sessions.get(connectionId)
    if (existing) {
      await existing.client.quit().catch(() => existing.client.disconnect())
      this.sessions.delete(connectionId)
    }
  }

  isConnected(connectionId: string): boolean {
    return this.sessions.has(connectionId)
  }

  async listDatabases(connectionId: string): Promise<string[]> {
    const session = this.getSession(connectionId)
    let count = 16
    try {
      const res = await session.client.call('CONFIG', 'GET', 'databases')
      if (Array.isArray(res) && res.length >= 2) {
        const parsed = Number(res[1])
        if (Number.isInteger(parsed) && parsed > 0 && parsed <= 32) {
          count = parsed
        }
      }
    } catch {
      count = 1
    }
    const defaultIndex = parseRedisDbIndex(session.config.database)
    const list = Array.from({ length: count }, (_, idx) => `db${idx}`)
    if (!list.includes(`db${defaultIndex}`)) {
      list.unshift(`db${defaultIndex}`)
    }
    return list
  }

  async listTables(
    connectionId: string,
    database?: string,
  ): Promise<DatabaseTableEntry[]> {
    const session = this.getSession(connectionId)
    await this.ensureSelectedDb(session, database)
    const keys = await this.scanKeys(session.client, '*', 100)
    const entries: DatabaseTableEntry[] = [{ name: 'all_keys', type: 'table' }]
    for (const key of keys) {
      entries.push({ name: key, type: 'table' })
    }
    return entries
  }

  async getTableMetadata(
    connectionId: string,
    table: string,
    database?: string,
  ): Promise<TableMetadata> {
    const session = this.getSession(connectionId)
    const dbLabel = await this.ensureSelectedDb(session, database)
    const dbSize = await session.client.dbsize().catch(() => 0)

    let sizeLabel = '0 B'
    try {
      const memInfo = await session.client.info('memory')
      const match = memInfo.match(/used_memory_human:([^\r\n]+)/)
      if (match?.[1]) sizeLabel = match[1].trim()
    } catch {
      // ignore restricted INFO
    }

    const columns: DatabaseColumnMeta[] = [
      {
        name: 'key',
        dataType: 'STRING',
        nullable: false,
        defaultValue: 'NULL',
        key: 'PK',
        comment: 'Redis key name',
      },
      {
        name: 'type',
        dataType: 'ENUM',
        nullable: false,
        defaultValue: 'string',
        comment: 'string | hash | list | set | zset',
      },
      {
        name: 'ttl',
        dataType: 'INTEGER',
        nullable: false,
        defaultValue: '-1',
        comment: 'Time-to-live in seconds (-1 = persistent)',
      },
      {
        name: 'value',
        dataType: 'TEXT',
        nullable: true,
        defaultValue: 'NULL',
        comment: 'Serialized key value',
      },
    ]

    let rowCount = dbSize
    if (table !== 'all_keys') {
      const exists = await session.client.type(table).catch(() => 'none')
      rowCount = exists === 'none' ? 0 : 1
    }

    return {
      connectionId,
      database: dbLabel,
      tableName: table,
      rowCount,
      sizeLabel,
      collation: 'UTF-8 Binary',
      columns,
      indexes: [
        {
          name: 'keyspace_hash',
          columns: 'key',
          type: 'HASH',
          unique: true,
        },
      ],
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
      throw new Error('Perintah Redis kosong.')
    }

    const session = this.getSession(connectionId)
    await this.ensureSelectedDb(session, options?.database)
    const maxLimit = Math.max(1, Math.min(options?.limit ?? 200, 5000))
    const startedAt = performance.now()

    try {
      // 1. SQL-like browse fallback (DataBrowser / Explorer / Sidebar)
      const selectMatch = trimmed.match(
        /^SELECT\s+\*\s+FROM\s+[`"]?([^`";\s]+)[`"]?(?:\s+LIMIT\s+(\d+))?\s*;?$/i,
      )
      if (selectMatch?.[1]) {
        const target = selectMatch[1]
        const reqLimit = selectMatch[2]
          ? Math.min(Number(selectMatch[2]), maxLimit)
          : maxLimit

        const keysToRead =
          target === 'all_keys'
            ? await this.scanKeys(session.client, '*', reqLimit)
            : target.includes('*')
              ? await this.scanKeys(session.client, target, reqLimit)
              : [target]

        const rows = await Promise.all(
          keysToRead.map((k) => this.readKeyPreview(session.client, k)),
        )

        return {
          columns: ['key', 'type', 'ttl', 'value'],
          rows,
          rowCount: rows.length,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        }
      }

      // 2. JSON command or scan helper
      if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed) as {
          action?: string
          pattern?: string
          limit?: number
          command?: string
          args?: Array<string | number>
        }
        if (parsed.action === 'scan') {
          const keys = await this.scanKeys(
            session.client,
            parsed.pattern ?? '*',
            Math.min(parsed.limit ?? maxLimit, maxLimit),
          )
          const rows = await Promise.all(
            keys.map((k) => this.readKeyPreview(session.client, k)),
          )
          return {
            columns: ['key', 'type', 'ttl', 'value'],
            rows,
            rowCount: rows.length,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }
        if (parsed.command) {
          const raw = await session.client.call(
            parsed.command,
            ...(parsed.args ?? []),
          )
          return {
            columns: ['result'],
            rows: [{ result: normalizeRedisResultValue(raw) }],
            rowCount: 1,
            durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
          }
        }
      }

      // 3. Native Redis CLI command line (split first line or semicolon-free command)
      const tokens = tokenizeRedisCommand(trimmed.replace(/;+$/, ''))
      const [cmd, ...args] = tokens
      if (!cmd) {
        throw new Error('Perintah Redis tidak valid.')
      }
      const upperCmd = cmd.toUpperCase()

      if (upperCmd === 'KEYS' || upperCmd === 'SCAN') {
        const pattern =
          upperCmd === 'KEYS'
            ? args[0] ?? '*'
            : args[1] === 'MATCH'
              ? args[2] ?? '*'
              : '*'
        const keys = await this.scanKeys(session.client, pattern, maxLimit)
        const rows = await Promise.all(
          keys.map((k) => this.readKeyPreview(session.client, k)),
        )
        return {
          columns: ['key', 'type', 'ttl', 'value'],
          rows,
          rowCount: rows.length,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        }
      }

      const raw = await session.client.call(upperCmd, ...args)
      if (Array.isArray(raw)) {
        const rows = raw.slice(0, maxLimit).map((item, index) => ({
          index,
          value: normalizeRedisResultValue(item),
        }))
        return {
          columns: ['index', 'value'],
          rows,
          rowCount: rows.length,
          durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        }
      }

      return {
        columns: ['result'],
        rows: [{ result: normalizeRedisResultValue(raw) }],
        rowCount: 1,
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
      }
    } catch (error) {
      throw new Error(
        extractErrorMessage(error, 'Gagal mengeksekusi perintah Redis.'),
        { cause: error },
      )
    }
  }
}
