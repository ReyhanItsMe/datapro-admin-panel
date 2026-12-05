import { describe, expect, it } from 'vitest'
import { connectionFormSchema } from './connectionSchema'

describe('connectionFormSchema', () => {
  it('validates a standard PostgreSQL connection', () => {
    const res = connectionFormSchema.safeParse({
      name: 'Local PG',
      engine: 'postgresql',
      group: 'Local',
      host: '127.0.0.1',
      port: '5432',
      database: 'datapro_core',
      username: 'postgres',
      ssl: false,
    })
    expect(res.success).toBe(true)
  })

  it('requires filePath for sqlite instead of host/port', () => {
    const missingFile = connectionFormSchema.safeParse({
      name: 'Local SQLite',
      engine: 'sqlite',
      group: 'Local',
      database: 'main',
      ssl: false,
    })
    expect(missingFile.success).toBe(false)

    const validSqlite = connectionFormSchema.safeParse({
      name: 'Local SQLite',
      engine: 'sqlite',
      group: 'Local',
      database: 'main',
      filePath: 'storage/app.sqlite',
      ssl: false,
    })
    expect(validSqlite.success).toBe(true)
  })

  it('rejects out-of-range TCP port for MySQL', () => {
    const res = connectionFormSchema.safeParse({
      name: 'MySQL Bad Port',
      engine: 'mysql',
      group: 'Development',
      host: '127.0.0.1',
      port: '70000',
      database: 'app',
      username: 'root',
      ssl: false,
    })
    expect(res.success).toBe(false)
  })

  it('allows local MongoDB and Redis without username', () => {
    const mongo = connectionFormSchema.safeParse({
      name: 'Local Mongo',
      engine: 'mongodb',
      group: 'Local',
      host: '127.0.0.1',
      port: '27017',
      database: 'test',
      username: '',
      ssl: false,
    })
    expect(mongo.success).toBe(true)

    const redis = connectionFormSchema.safeParse({
      name: 'Local Redis',
      engine: 'redis',
      group: 'Local',
      host: '127.0.0.1',
      port: '6379',
      database: '0',
      username: '',
      ssl: false,
    })
    expect(redis.success).toBe(true)
  })
})
