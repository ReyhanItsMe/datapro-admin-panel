export interface MongoDocumentItem {
  _id: string
  collectionId: string
  document: Record<string, unknown>
}

export interface MongoCollectionMeta {
  id: string
  database: string
  name: string
  avgObjSize: string
  indexes: string[]
}

export type RedisValueType = 'STRING' | 'HASH' | 'LIST' | 'ZSET'

export interface RedisKeyEntry {
  key: string
  type: RedisValueType
  ttlSeconds: number // -1 = persistent
  sizeBytes: number
  value: string | Record<string, string> | string[]
}

export const MOCK_MONGO_COLLECTIONS: MongoCollectionMeta[] = [
  {
    id: 'events',
    database: 'analytics_db',
    name: 'events',
    avgObjSize: '412 B',
    indexes: ['_id_', 'event_1_createdAt_-1', 'actor.userId_1'],
  },
  {
    id: 'user_sessions',
    database: 'analytics_db',
    name: 'user_sessions',
    avgObjSize: '290 B',
    indexes: ['_id_', 'tokenHash_1', 'expiresAt_1'],
  },
]

export const INITIAL_MONGO_DOCUMENTS: MongoDocumentItem[] = [
  {
    _id: '674f9a10c8e21a001f44b101',
    collectionId: 'events',
    document: {
      _id: '674f9a10c8e21a001f44b101',
      event: 'query_execute',
      engine: 'postgresql',
      durationMs: 11,
      actor: { userId: 1, username: 'admin', ip: '127.0.0.1' },
      tags: ['sql', 'select', 'datapro_core'],
      createdAt: '2026-12-04T08:41:12.000Z',
    },
  },
  {
    _id: '674f9a10c8e21a001f44b102',
    collectionId: 'events',
    document: {
      _id: '674f9a10c8e21a001f44b102',
      event: 'backup_created',
      engine: 'mysql',
      archive: 'backup_ecommerce_id_20261204.sql.gz',
      checksumValid: true,
      actor: { userId: 1, username: 'admin', ip: '127.0.0.1' },
      createdAt: '2026-12-04T09:05:44.000Z',
    },
  },
  {
    _id: '674f9a10c8e21a001f44b103',
    collectionId: 'events',
    document: {
      _id: '674f9a10c8e21a001f44b103',
      event: 'connection_tested',
      engine: 'mongodb',
      latencyMs: 6,
      ok: true,
      createdAt: '2026-12-04T09:12:08.000Z',
    },
  },
  {
    _id: '674f9b20d1a04c002081a201',
    collectionId: 'user_sessions',
    document: {
      _id: '674f9b20d1a04c002081a201',
      username: 'admin',
      client: 'Chrome 131 / Linux',
      host: '127.0.0.1',
      mfaVerified: false,
      active: true,
      expiresAt: '2026-12-05T08:00:00.000Z',
    },
  },
  {
    _id: '674f9b20d1a04c002081a202',
    collectionId: 'user_sessions',
    document: {
      _id: '674f9b20d1a04c002081a202',
      username: 'readonly_auditor',
      client: 'Termux CLI / Android',
      host: '127.0.0.1',
      active: true,
      expiresAt: '2026-12-04T20:00:00.000Z',
    },
  },
]

export const INITIAL_REDIS_KEYS: RedisKeyEntry[] = [
  {
    key: 'session:admin',
    type: 'HASH',
    ttlSeconds: 3540,
    sizeBytes: 184,
    value: {
      userId: '1',
      role: 'Superuser',
      ip: '127.0.0.1',
      lastSeen: '2026-12-04T09:15:20Z',
    },
  },
  {
    key: 'cache:dashboard:stats',
    type: 'STRING',
    ttlSeconds: 295,
    sizeBytes: 128,
    value: JSON.stringify(
      {
        activeConnections: 4,
        healthyDatabases: 6,
        queriesToday: 128,
        avgLatencyMs: 14,
      },
      null,
      2,
    ),
  },
  {
    key: 'rate_limit:127.0.0.1',
    type: 'STRING',
    ttlSeconds: 42,
    sizeBytes: 16,
    value: '18',
  },
  {
    key: 'queue:jobs:pending',
    type: 'LIST',
    ttlSeconds: -1,
    sizeBytes: 248,
    value: [
      '{"job":"backup_verify","target":"datapro_core"}',
      '{"job":"export_csv","table":"orders"}',
      '{"job":"schema_refresh","conn":"conn-mysql"}',
    ],
  },
  {
    key: 'metrics:slow_queries:zset',
    type: 'ZSET',
    ttlSeconds: 86400,
    sizeBytes: 196,
    value: [
      '29ms :: EXPLAIN SELECT id FROM orders',
      '18ms :: SHOW TABLE STATUS',
      '11ms :: SELECT * FROM users LIMIT 25',
    ],
  },
]
