import { describe, expect, it } from 'vitest'
import { buildMongoUri } from '../../packages/adapters/mongodb/src/mongodbAdapter.js'
import { buildMysqlConnectionOptions } from '../../packages/adapters/mysql/src/mysqlAdapter.js'
import { buildPostgresPoolConfig } from '../../packages/adapters/postgresql/src/postgresqlAdapter.js'
import { buildRedisOptions } from '../../packages/adapters/redis/src/redisAdapter.js'
import type { ConnectionConfig } from '../../packages/contracts/src/index.js'

const baseConfig: ConnectionConfig = {
  id: 'ssl-test',
  name: 'TLS DB',
  engine: 'postgresql',
  group: 'Production',
  host: 'db.example.com',
  port: 5432,
  database: 'prod',
  username: 'admin',
  password: 'secret',
  ssl: true,
  sslOptions: {
    ca: 'CA_PEM',
    cert: 'CERT_PEM',
    key: 'KEY_PEM',
    rejectUnauthorized: false,
  },
}

describe('Adapter Custom SSL & Configuration Integration', () => {
  it('propagates custom CA/cert/key and rejectUnauthorized across MySQL, PostgreSQL, MongoDB, and Redis', () => {
    const pgOpts = buildPostgresPoolConfig(baseConfig)
    expect(pgOpts.ssl).toEqual({
      ca: 'CA_PEM',
      cert: 'CERT_PEM',
      key: 'KEY_PEM',
      rejectUnauthorized: false,
    })

    const mysqlOpts = buildMysqlConnectionOptions({
      ...baseConfig,
      engine: 'mysql',
      port: 3306,
    })
    expect(mysqlOpts.ssl).toMatchObject({
      ca: 'CA_PEM',
      cert: 'CERT_PEM',
      key: 'KEY_PEM',
      rejectUnauthorized: false,
    })

    const mongoBuilt = buildMongoUri({
      ...baseConfig,
      engine: 'mongodb',
      port: 27017,
    })
    expect(mongoBuilt.options.tls).toBe(true)
    expect(mongoBuilt.options.tlsAllowInvalidCertificates).toBe(true)
    expect(mongoBuilt.options.ca).toBe('CA_PEM')

    const redisOpts = buildRedisOptions({
      ...baseConfig,
      engine: 'redis',
      port: 6379,
      database: '0',
    })
    expect(redisOpts.tls).toEqual({
      ca: 'CA_PEM',
      cert: 'CERT_PEM',
      key: 'KEY_PEM',
      rejectUnauthorized: false,
    })
  })
})
