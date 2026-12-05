import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ConnectionConfig } from '@datapro/contracts'
import { afterEach, describe, expect, it } from 'vitest'
import { SqliteAdapter, createSqliteDatabaseFile } from './index.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('@datapro/adapter-sqlite', () => {
  it('creates a sample sqlite file, tests connection, inspects metadata, and persists writes', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-sqlite-'))
    tempDirs.push(tempDir)
    const dbFile = path.join(tempDir, 'school.sqlite')

    await createSqliteDatabaseFile(dbFile, true)
    expect(fs.existsSync(dbFile)).toBe(true)

    const adapter = new SqliteAdapter({ baseDir: tempDir })
    const config: ConnectionConfig = {
      id: 'conn-sqlite-test',
      name: 'School SQLite',
      engine: 'sqlite',
      group: 'Local',
      host: 'localhost',
      port: 0,
      database: 'main',
      username: 'local',
      filePath: 'school.sqlite',
      ssl: false,
    }

    const testResult = await adapter.testConnection(config)
    expect(testResult.ok).toBe(true)
    expect(testResult.serverVersion).toContain('SQLite')

    await adapter.connect(config)
    expect(adapter.isConnected(config.id)).toBe(true)

    const dbs = await adapter.listDatabases(config.id)
    expect(dbs).toContain('main')

    const tables = await adapter.listTables(config.id)
    expect(tables.map((t) => t.name)).toEqual([
      'courses',
      'enrollments',
      'users',
    ])

    const meta = await adapter.getTableMetadata(config.id, 'enrollments')
    expect(meta.rowCount).toBe(2)
    expect(meta.foreignKeys).toHaveLength(2)

    await adapter.executeQuery(
      config.id,
      "INSERT INTO users (full_name, email, role) VALUES ('Andi', 'andi@test.id', 'student')",
    )
    await adapter.disconnect(config.id)

    // Re-open with a fresh adapter instance to verify persistence on disk
    const adapter2 = new SqliteAdapter({ baseDir: tempDir })
    await adapter2.connect(config)
    const queryRes = await adapter2.executeQuery(
      config.id,
      "SELECT full_name FROM users WHERE email = 'andi@test.id'",
    )
    expect(queryRes.rows[0]?.full_name).toBe('Andi')
    await adapter2.disconnect(config.id)
  })

  it('returns ok=false when sqlite file does not exist', async () => {
    const adapter = new SqliteAdapter({ baseDir: os.tmpdir() })
    const res = await adapter.testConnection({
      id: 'missing',
      name: 'Missing',
      engine: 'sqlite',
      group: 'Local',
      host: 'localhost',
      port: 0,
      database: 'main',
      username: 'local',
      filePath: 'does-not-exist-12345.sqlite',
      ssl: false,
    })
    expect(res.ok).toBe(false)
    expect(res.message).toContain('tidak ditemukan')
  })
})
