import type { ConnectionConfig } from '@datapro/contracts'
import { describe, expect, it, vi } from 'vitest'
import {
  RedisAdapter,
  buildRedisOptions,
  parseRedisDbIndex,
  tokenizeRedisCommand,
  type RedisClientLike,
  type RedisDriver,
} from './redisAdapter.js'

const sampleConfig: ConnectionConfig = {
  id: 'redis-1',
  name: 'Local Redis',
  engine: 'redis',
  group: 'Local',
  host: '127.0.0.1',
  port: 6379,
  database: '0',
  username: '',
  password: '',
  ssl: false,
}

describe('RedisAdapter', () => {
  it('parses db index, connection options, and quoted CLI tokens', () => {
    expect(parseRedisDbIndex('db3')).toBe(3)
    expect(parseRedisDbIndex('12')).toBe(12)
    expect(parseRedisDbIndex('invalid')).toBe(0)

    const local = buildRedisOptions(sampleConfig)
    expect(local.host).toBe('127.0.0.1')
    expect(local.port).toBe(6379)
    expect(local.tls).toBeUndefined()

    const tlsOpts = buildRedisOptions({
      ...sampleConfig,
      password: 'secret',
      ssl: true,
    })
    expect(tlsOpts.tls).toEqual({})
    expect(tlsOpts.password).toBe('secret')

    expect(tokenizeRedisCommand('SET "greeting:1" "hello world"')).toEqual([
      'SET',
      'greeting:1',
      'hello world',
    ])
  })

  it('connects, scans keys, inspects metadata, and runs Redis CLI & browse fallback', async () => {
    const fakeClient: RedisClientLike = {
      connect: vi.fn(async () => undefined),
      quit: vi.fn(async () => 'OK'),
      disconnect: vi.fn(),
      ping: vi.fn(async () => 'PONG'),
      select: vi.fn(async () => 'OK'),
      dbsize: vi.fn(async () => 2),
      info: vi.fn(async (sec?: string) =>
        sec === 'memory'
          ? 'used_memory_human:1.25M\r\n'
          : 'redis_version:7.2.5\r\n',
      ),
      scan: vi.fn(async () => ['0', ['session:1', 'config:app']]),
      type: vi.fn(async () => 'string'),
      ttl: vi.fn(async () => -1),
      get: vi.fn(async (k: string) => (k === 'session:1' ? 'alice' : 'prod')),
      hgetall: vi.fn(async () => ({})),
      lrange: vi.fn(async () => []),
      smembers: vi.fn(async () => []),
      zrange: vi.fn(async () => []),
      call: vi.fn(async (cmd: string, ...args: Array<string | number>) => {
        if (cmd === 'CONFIG') return ['databases', '16']
        if (cmd === 'GET' && args[0] === 'session:1') return 'alice'
        return 'OK'
      }),
    }

    const driver: RedisDriver = {
      createClient: () => fakeClient,
    }

    const adapter = new RedisAdapter({ driver })
    const testRes = await adapter.testConnection(sampleConfig)
    expect(testRes.ok).toBe(true)
    expect(testRes.serverVersion).toBe('Redis 7.2.5')

    await adapter.connect(sampleConfig)
    expect(await adapter.listDatabases(sampleConfig.id)).toHaveLength(16)

    const tables = await adapter.listTables(sampleConfig.id)
    expect(tables.map((t) => t.name)).toEqual([
      'all_keys',
      'config:app',
      'session:1',
    ])

    const meta = await adapter.getTableMetadata(sampleConfig.id, 'all_keys')
    expect(meta.rowCount).toBe(2)
    expect(meta.sizeLabel).toBe('1.25M')

    const browseRes = await adapter.executeQuery(
      sampleConfig.id,
      'SELECT * FROM "all_keys" LIMIT 10;',
    )
    expect(browseRes.rowCount).toBe(2)
    expect(browseRes.rows[0]?.key).toBe('config:app')

    const cliRes = await adapter.executeQuery(sampleConfig.id, 'GET session:1')
    expect(cliRes.rows[0]?.result).toBe('alice')

    await adapter.disconnect(sampleConfig.id)
    expect(adapter.isConnected(sampleConfig.id)).toBe(false)
  })
})
