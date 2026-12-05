import type { ConnectionConfig } from '@datapro/contracts'
import { ObjectId } from 'mongodb'
import { describe, expect, it, vi } from 'vitest'
import {
  MongoAdapter,
  buildMongoUri,
  type MongoClientLike,
  type MongoDriver,
} from './mongodbAdapter.js'

const sampleConfig: ConnectionConfig = {
  id: 'mongo-1',
  name: 'Local Mongo',
  engine: 'mongodb',
  group: 'Local',
  host: '127.0.0.1',
  port: 27017,
  database: 'app_mongo',
  username: '',
  password: '',
  ssl: false,
}

describe('MongoAdapter', () => {
  it('builds local, auth, and Atlas SRV URIs properly', () => {
    const local = buildMongoUri(sampleConfig)
    expect(local.uri).toBe('mongodb://127.0.0.1:27017/app_mongo')
    expect(local.options.tls).toBeUndefined()

    const atlas = buildMongoUri({
      ...sampleConfig,
      host: 'cluster0.abcde.mongodb.net',
      username: 'admin',
      password: 'p@ss',
      ssl: true,
    })
    expect(atlas.uri).toBe(
      'mongodb+srv://admin:p%40ss@cluster0.abcde.mongodb.net/app_mongo?authSource=admin',
    )
    expect(atlas.options.tls).toBe(true)
  })

  it('connects, lists collections, inspects metadata, and executes MQL & SQL fallback', async () => {
    const oid = new ObjectId()
    const docs = [{ _id: oid, name: 'Budi', active: true }]

    const fakeColl = {
      find: () => ({
        sort: () => ({
          limit: () => ({ toArray: async () => docs }),
        }),
        limit: () => ({ toArray: async () => docs }),
      }),
      aggregate: () => ({
        limit: () => ({ toArray: async () => docs }),
      }),
      insertOne: vi.fn(async () => ({ insertedId: oid })),
      insertMany: vi.fn(async () => ({ insertedCount: 1 })),
      updateOne: vi.fn(async () => ({ modifiedCount: 1 })),
      updateMany: vi.fn(async () => ({ modifiedCount: 1 })),
      deleteOne: vi.fn(async () => ({ deletedCount: 1 })),
      deleteMany: vi.fn(async () => ({ deletedCount: 1 })),
      countDocuments: vi.fn(async () => 1),
      indexes: vi.fn(async () => [{ name: '_id_', key: { _id: 1 }, unique: true }]),
      drop: vi.fn(async () => true),
    }

    const fakeDb = {
      command: vi.fn(async (cmd: Record<string, unknown>) => {
        if ('buildInfo' in cmd) return { version: '7.0.8' }
        if ('collStats' in cmd) return { size: 4096, count: 1 }
        return { ok: 1 }
      }),
      listCollections: () => ({
        toArray: async () => [{ name: 'users', type: 'collection' }],
      }),
      createCollection: vi.fn(async () => undefined),
      collection: () => fakeColl,
      admin: () => ({
        listDatabases: async () => ({
          databases: [{ name: 'admin' }, { name: 'app_mongo' }],
        }),
      }),
    }

    const fakeClient: MongoClientLike = {
      connect: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
      db: () => fakeDb,
    }

    const driver: MongoDriver = {
      createClient: () => fakeClient,
    }

    const adapter = new MongoAdapter({ driver })
    const testRes = await adapter.testConnection(sampleConfig)
    expect(testRes.ok).toBe(true)
    expect(testRes.serverVersion).toBe('MongoDB 7.0.8')

    await adapter.connect(sampleConfig)
    expect(await adapter.listDatabases(sampleConfig.id)).toEqual(['app_mongo'])
    expect(await adapter.listTables(sampleConfig.id)).toEqual([
      { name: 'users', type: 'table' },
    ])

    const meta = await adapter.getTableMetadata(sampleConfig.id, 'users')
    expect(meta.rowCount).toBe(1)
    expect(meta.columns.find((c) => c.name === '_id')?.key).toBe('PK')

    const mqlRes = await adapter.executeQuery(
      sampleConfig.id,
      JSON.stringify({ collection: 'users', action: 'find', limit: 10 }),
    )
    expect(mqlRes.rows[0]).toEqual({
      _id: oid.toHexString(),
      name: 'Budi',
      active: true,
    })

    const sqlRes = await adapter.executeQuery(
      sampleConfig.id,
      'SELECT * FROM "users" LIMIT 25;',
    )
    expect(sqlRes.rowCount).toBe(1)

    await adapter.disconnect(sampleConfig.id)
    expect(adapter.isConnected(sampleConfig.id)).toBe(false)
  })
})
