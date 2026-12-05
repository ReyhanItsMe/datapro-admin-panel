import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { DatabaseEngineId } from '@datapro/contracts'
import { decryptSecret } from '@datapro/security'
import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'
import { monitoringService } from './monitoringService.js'
import { resolveStorageDir } from './settingsService.js'

const execFileAsync = promisify(execFile)

export interface BackupCapabilities {
  mysqldump: boolean
  pg_dump: boolean
  mongodump: boolean
}

export interface BackupSnapshotRecord {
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

export type BackupScheduleInterval = 'hourly' | 'every6h' | 'daily' | 'weekly'

export interface BackupScheduleRecord {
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

export interface CreateBackupScheduleInput {
  connectionId: string
  database?: string
  scope?: 'Full Database' | 'Selected Tables'
  tables?: string[]
  interval: BackupScheduleInterval
}

const INTERVAL_MS: Record<BackupScheduleInterval, number> = {
  hourly: 60 * 60 * 1000,
  every6h: 6 * 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
}

export interface CreateBackupInput {
  connectionId: string
  database?: string
  scope?: 'Full Database' | 'Selected Tables'
  tables?: string[]
  mode?: 'logical' | 'native'
}

function quoteId(id: string, engine: DatabaseEngineId): string {
  if (engine === 'mysql' || engine === 'mariadb') {
    return `\`${id.replaceAll('`', '``')}\``
  }
  return `"${id.replaceAll('"', '""')}"`
}

function toSqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL'
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL'
  if (typeof val === 'boolean') return val ? '1' : '0'
  return `'${String(val).replace(/'/g, "''")}'`
}

function sha256Hex(content: Buffer | string): string {
  return crypto.createHash('sha256').update(content).digest('hex')
}

export class BackupService {
  private getManifestPath(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'backups.json')
  }

  private getBackupsDir(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'backups')
  }

  private readManifest(config: RuntimeConfig): BackupSnapshotRecord[] {
    const file = this.getManifestPath(config)
    if (!fs.existsSync(file)) return []
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown
      return Array.isArray(parsed) ? (parsed as BackupSnapshotRecord[]) : []
    } catch {
      return []
    }
  }

  private writeManifest(
    config: RuntimeConfig,
    records: BackupSnapshotRecord[],
  ): void {
    const file = this.getManifestPath(config)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${JSON.stringify(records, null, 2)}\n`, 'utf8')
  }

  private async hasBinary(bin: string): Promise<boolean> {
    try {
      await execFileAsync(bin, ['--version'], { timeout: 1500 })
      return true
    } catch {
      return false
    }
  }

  async getCapabilities(): Promise<BackupCapabilities> {
    const [mysqldump, pg_dump, mongodump] = await Promise.all([
      this.hasBinary('mysqldump'),
      this.hasBinary('pg_dump'),
      this.hasBinary('mongodump'),
    ])
    return { mysqldump, pg_dump, mongodump }
  }

  list(config: RuntimeConfig): BackupSnapshotRecord[] {
    const backupsDir = this.getBackupsDir(config)
    return this.readManifest(config).map((rec) => {
      const filePath = path.join(backupsDir, path.basename(rec.fileName))
      return {
        ...rec,
        verified: fs.existsSync(filePath),
      }
    })
  }

  getBackupFile(
    config: RuntimeConfig,
    backupId: string,
  ): { record: BackupSnapshotRecord; filePath: string } {
    const record = this.readManifest(config).find((r) => r.id === backupId)
    if (!record) {
      throw new Error('Arsip backup tidak ditemukan.')
    }
    const filePath = path.join(
      this.getBackupsDir(config),
      path.basename(record.fileName),
    )
    if (!fs.existsSync(filePath)) {
      throw new Error('File backup tidak ditemukan di disk.')
    }
    return { record, filePath }
  }

  async create(
    config: RuntimeConfig,
    input: CreateBackupInput,
  ): Promise<BackupSnapshotRecord> {
    const profile = connectionService.getRecord(config, input.connectionId)
    if (!profile) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }
    const adapter = connectionService.getAdapter(profile.engine)
    if (!adapter || !adapter.isConnected(profile.id)) {
      throw new Error('Koneksi database belum terhubung. Hubungkan terlebih dahulu.')
    }

    const targetDb = input.database?.trim() || profile.database || 'main'
    const scope = input.scope ?? 'Full Database'
    const allEntries = await adapter.listTables(profile.id, targetDb)
    const tableOnly = allEntries
      .filter((e) => e.type === 'table')
      .map((e) => e.name)

    const selectedTables =
      scope === 'Selected Tables' && input.tables && input.tables.length > 0
        ? tableOnly.filter((t) => input.tables?.includes(t))
        : tableOnly

    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const safeDb = targetDb.replace(/[^a-zA-Z0-9_-]/g, '_') || 'db'
    const ext =
      profile.engine === 'mongodb' || profile.engine === 'redis'
        ? 'json'
        : 'sql'
    const fileName = `datapro-backup-${profile.engine}-${safeDb}-${stamp}.${ext}`
    const backupsDir = this.getBackupsDir(config)
    fs.mkdirSync(backupsDir, { recursive: true })
    const outPath = path.join(backupsDir, fileName)

    let payloadText: string | null = null
    let buf: Buffer | null = null

    if (input.mode === 'native') {
      const plainPassword = profile.encryptedPassword
        ? decryptSecret(profile.encryptedPassword, config.auth.blowfishSecret)
        : ''
      if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
        if (!(await this.hasBinary('mysqldump'))) {
          throw new Error('CLI mysqldump tidak terpasang di host server.')
        }
        const args = [
          '-h',
          profile.host || '127.0.0.1',
          '-P',
          String(profile.port || 3306),
          '-u',
          profile.username || 'root',
        ]
        if (plainPassword) {
          args.push(`-p${plainPassword}`)
        }
        args.push(targetDb)
        if (scope === 'Selected Tables' && selectedTables.length > 0) {
          args.push(...selectedTables)
        }
        const { stdout } = await execFileAsync('mysqldump', args, {
          maxBuffer: 64 * 1024 * 1024,
        })
        payloadText = stdout
      } else if (profile.engine === 'postgresql') {
        if (!(await this.hasBinary('pg_dump'))) {
          throw new Error('CLI pg_dump tidak terpasang di host server.')
        }
        const args = [
          '-h',
          profile.host || '127.0.0.1',
          '-p',
          String(profile.port || 5432),
          '-U',
          profile.username || 'postgres',
          '-d',
          targetDb,
        ]
        if (scope === 'Selected Tables') {
          for (const t of selectedTables) {
            args.push('-t', t)
          }
        }
        const { stdout } = await execFileAsync('pg_dump', args, {
          env: {
            ...process.env,
            PGPASSWORD: plainPassword,
          },
          maxBuffer: 64 * 1024 * 1024,
        })
        payloadText = stdout
      } else if (profile.engine === 'mongodb') {
        if (!(await this.hasBinary('mongodump'))) {
          throw new Error('CLI mongodump tidak terpasang di host server.')
        }
        const archiveFile = outPath.replace(/\.json$/, '.archive.gz')
        const args = [
          '--host',
          profile.host || '127.0.0.1',
          '--port',
          String(profile.port || 27017),
          '--db',
          targetDb,
          '--gzip',
          `--archive=${archiveFile}`,
        ]
        if (profile.username) {
          args.push('--username', profile.username)
        }
        if (plainPassword) {
          args.push('--password', plainPassword)
        }
        await execFileAsync('mongodump', args, { timeout: 120_000 })
        buf = fs.readFileSync(archiveFile)
      }
    }

    if (payloadText === null && buf === null) {
      if (profile.engine === 'mongodb') {
      const collections: Record<string, unknown[]> = {}
      for (const coll of selectedTables) {
        const res = await adapter.executeQuery(
          profile.id,
          JSON.stringify({ collection: coll, action: 'find', limit: 5000 }),
          { database: targetDb, limit: 5000 },
        )
        collections[coll] = res.rows
      }
      payloadText = JSON.stringify(
        {
          format: 'datapro-mongodb-backup-v1',
          database: targetDb,
          createdAt: new Date().toISOString(),
          collections,
        },
        null,
        2,
      )
    } else if (profile.engine === 'redis') {
      const res = await adapter.executeQuery(
        profile.id,
        'SELECT * FROM "all_keys" LIMIT 5000;',
        { database: targetDb, limit: 5000 },
      )
      payloadText = JSON.stringify(
        {
          format: 'datapro-redis-backup-v1',
          database: targetDb,
          createdAt: new Date().toISOString(),
          keys: res.rows,
        },
        null,
        2,
      )
    } else {
      const blocks: string[] = [
        `-- DataPro Backup (${profile.engine.toUpperCase()})`,
        `-- Database: ${targetDb}`,
        `-- Created: ${new Date().toISOString()}`,
        '',
      ]
      if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
        blocks.push('SET FOREIGN_KEY_CHECKS = 0;')
      }

      for (const tableName of selectedTables) {
        const meta = await adapter.getTableMetadata(
          profile.id,
          tableName,
          targetDb,
        )
        const quotedTable = quoteId(tableName, profile.engine)
        if (meta.columns.length > 0) {
          const colsDef = meta.columns
            .map((c) => {
              const parts = [`  ${quoteId(c.name, profile.engine)} ${c.dataType}`]
              if (!c.nullable) parts.push('NOT NULL')
              if (c.key === 'PK') parts.push('PRIMARY KEY')
              return parts.join(' ')
            })
            .join(',\n')
          blocks.push(`CREATE TABLE IF NOT EXISTS ${quotedTable} (\n${colsDef}\n);`)
        }

        const dataRes = await adapter.executeQuery(
          profile.id,
          `SELECT * FROM ${quotedTable} LIMIT 5000;`,
          { database: targetDb, limit: 5000 },
        )
        for (const row of dataRes.rows) {
          const cols = Object.keys(row)
            .map((c) => quoteId(c, profile.engine))
            .join(', ')
          const vals = Object.values(row)
            .map((v) => toSqlLiteral(v))
            .join(', ')
          if (profile.engine === 'sqlite') {
            blocks.push(
              `INSERT OR REPLACE INTO ${quotedTable} (${cols}) VALUES (${vals});`,
            )
          } else if (
            profile.engine === 'mysql' ||
            profile.engine === 'mariadb'
          ) {
            blocks.push(
              `INSERT IGNORE INTO ${quotedTable} (${cols}) VALUES (${vals});`,
            )
          } else {
            blocks.push(
              `INSERT INTO ${quotedTable} (${cols}) VALUES (${vals}) ON CONFLICT DO NOTHING;`,
            )
          }
        }
        blocks.push('')
      }

      if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
        blocks.push('SET FOREIGN_KEY_CHECKS = 1;')
      }
      payloadText = blocks.join('\n')
    }
    }

    if (!buf) {
      buf = Buffer.from(payloadText ?? '', 'utf8')
      fs.writeFileSync(outPath, buf)
    }

    const finalFileName =
      input.mode === 'native' && profile.engine === 'mongodb'
        ? fileName.replace(/\.json$/, '.archive.gz')
        : fileName

    const record: BackupSnapshotRecord = {
      id: `bkp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      connectionId: profile.id,
      connectionName: profile.name,
      engine: profile.engine,
      database: targetDb,
      scope,
      tablesCount: selectedTables.length,
      fileName: finalFileName,
      sizeBytes: buf.byteLength,
      checksumSha256: sha256Hex(buf),
      createdAt: new Date().toISOString(),
      verified: true,
    }

    const current = this.readManifest(config)
    current.unshift(record)
    this.writeManifest(config, current)
    monitoringService.recordLog(
      'info',
      'backup',
      `Backup "${fileName}" dibuat (${selectedTables.length} objek, ${buf.byteLength} bytes).`,
    )
    return record
  }

  async restore(
    config: RuntimeConfig,
    backupId: string,
  ): Promise<{ restored: boolean; checksumVerified: boolean }> {
    const { record, filePath } = this.getBackupFile(config, backupId)
    const rawBuf = fs.readFileSync(filePath)
    const actualHash = sha256Hex(rawBuf)
    if (actualHash !== record.checksumSha256) {
      throw new Error('Checksum SHA-256 file backup tidak cocok (korup/berubah).')
    }

    const adapter = connectionService.getAdapter(record.engine)
    if (!adapter || !adapter.isConnected(record.connectionId)) {
      throw new Error(
        `Koneksi "${record.connectionName}" belum terhubung untuk restore.`,
      )
    }

    const text = rawBuf.toString('utf8')

    if (record.engine === 'mongodb') {
      const parsed = JSON.parse(text) as {
        collections?: Record<string, Array<Record<string, unknown>>>
      }
      for (const [coll, docs] of Object.entries(parsed.collections ?? {})) {
        if (docs.length > 0) {
          await adapter.executeQuery(
            record.connectionId,
            JSON.stringify({
              collection: coll,
              action: 'insertMany',
              documents: docs,
            }),
            { database: record.database },
          )
        }
      }
    } else if (record.engine === 'redis') {
      const parsed = JSON.parse(text) as {
        keys?: Array<{ key?: string; type?: string; value?: string | null }>
      }
      for (const item of parsed.keys ?? []) {
        if (item.key && item.type === 'string' && item.value !== null && item.value !== undefined) {
          await adapter.executeQuery(
            record.connectionId,
            JSON.stringify({
              command: 'SET',
              args: [item.key, String(item.value)],
            }),
            { database: record.database },
          )
        }
      }
    } else {
      await adapter.executeQuery(record.connectionId, text, {
        database: record.database,
      })
    }

    monitoringService.recordLog(
      'info',
      'backup',
      `Restore dari "${record.fileName}" ke "${record.connectionName}" selesai.`,
    )
    return { restored: true, checksumVerified: true }
  }

  remove(config: RuntimeConfig, backupId: string): boolean {
    const records = this.readManifest(config)
    const target = records.find((r) => r.id === backupId)
    if (!target) return false

    const filePath = path.join(
      this.getBackupsDir(config),
      path.basename(target.fileName),
    )
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
    this.writeManifest(
      config,
      records.filter((r) => r.id !== backupId),
    )
    return true
  }

  private getSchedulesPath(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'backup-schedules.json')
  }

  private readSchedules(config: RuntimeConfig): BackupScheduleRecord[] {
    const file = this.getSchedulesPath(config)
    if (!fs.existsSync(file)) return []
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown
      return Array.isArray(parsed) ? (parsed as BackupScheduleRecord[]) : []
    } catch {
      return []
    }
  }

  private writeSchedules(
    config: RuntimeConfig,
    schedules: BackupScheduleRecord[],
  ): void {
    const file = this.getSchedulesPath(config)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${JSON.stringify(schedules, null, 2)}\n`, 'utf8')
  }

  listSchedules(config: RuntimeConfig): BackupScheduleRecord[] {
    return this.readSchedules(config)
  }

  createSchedule(
    config: RuntimeConfig,
    input: CreateBackupScheduleInput,
  ): BackupScheduleRecord {
    const profile = connectionService
      .list(config)
      .find((c) => c.id === input.connectionId)
    if (!profile) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }
    const now = Date.now()
    const created: BackupScheduleRecord = {
      id: `sch-${now}-${Math.random().toString(36).slice(2, 6)}`,
      connectionId: profile.id,
      connectionName: profile.name,
      database: input.database || profile.database,
      scope: input.scope ?? 'Full Database',
      tables: input.tables,
      interval: input.interval,
      enabled: true,
      lastRunAt: null,
      nextRunAt: new Date(now + INTERVAL_MS[input.interval]).toISOString(),
      createdAt: new Date(now).toISOString(),
    }
    const current = this.readSchedules(config)
    current.unshift(created)
    this.writeSchedules(config, current)
    monitoringService.recordLog(
      'info',
      'backup-scheduler',
      `Jadwal backup "${profile.name}" (${input.interval}) dibuat.`,
    )
    return created
  }

  toggleSchedule(
    config: RuntimeConfig,
    scheduleId: string,
    enabled: boolean,
  ): BackupScheduleRecord | null {
    const schedules = this.readSchedules(config)
    const idx = schedules.findIndex((s) => s.id === scheduleId)
    if (idx === -1) return null
    const updated: BackupScheduleRecord = {
      ...schedules[idx],
      enabled,
      nextRunAt: enabled
        ? new Date(Date.now() + INTERVAL_MS[schedules[idx].interval]).toISOString()
        : schedules[idx].nextRunAt,
    }
    schedules[idx] = updated
    this.writeSchedules(config, schedules)
    return updated
  }

  deleteSchedule(config: RuntimeConfig, scheduleId: string): boolean {
    const schedules = this.readSchedules(config)
    const next = schedules.filter((s) => s.id !== scheduleId)
    if (next.length === schedules.length) return false
    this.writeSchedules(config, next)
    return true
  }

  async runScheduleNow(
    config: RuntimeConfig,
    scheduleId: string,
  ): Promise<BackupSnapshotRecord> {
    const schedules = this.readSchedules(config)
    const idx = schedules.findIndex((s) => s.id === scheduleId)
    if (idx === -1) {
      throw new Error('Jadwal backup tidak ditemukan.')
    }
    const sch = schedules[idx]
    const snapshot = await this.create(config, {
      connectionId: sch.connectionId,
      database: sch.database,
      scope: sch.scope,
      tables: sch.tables,
    })
    const now = Date.now()
    schedules[idx] = {
      ...sch,
      lastRunAt: new Date(now).toISOString(),
      nextRunAt: new Date(now + INTERVAL_MS[sch.interval]).toISOString(),
    }
    this.writeSchedules(config, schedules)
    return snapshot
  }

  async runDueSchedules(config: RuntimeConfig): Promise<void> {
    const schedules = this.readSchedules(config)
    if (schedules.length === 0) return
    const now = Date.now()
    let changed = false

    for (let i = 0; i < schedules.length; i += 1) {
      const sch = schedules[i]
      if (!sch.enabled) continue
      const dueAt = Date.parse(sch.nextRunAt)
      if (!Number.isFinite(dueAt) || dueAt > now) continue

      const adapter = connectionService
        .list(config)
        .find((c) => c.id === sch.connectionId && c.status === 'connected')
      if (!adapter) {
        // Reschedule slightly ahead if connection isn't connected right now
        schedules[i] = {
          ...sch,
          nextRunAt: new Date(now + 5 * 60 * 1000).toISOString(),
        }
        changed = true
        continue
      }

      try {
        await this.create(config, {
          connectionId: sch.connectionId,
          database: sch.database,
          scope: sch.scope,
          tables: sch.tables,
        })
        schedules[i] = {
          ...sch,
          lastRunAt: new Date(now).toISOString(),
          nextRunAt: new Date(now + INTERVAL_MS[sch.interval]).toISOString(),
        }
        changed = true
      } catch (error) {
        monitoringService.recordLog(
          'error',
          'backup-scheduler',
          `Jadwal backup "${sch.connectionName}" gagal: ${
            error instanceof Error ? error.message : 'Error'
          }`,
        )
      }
    }

    if (changed) {
      this.writeSchedules(config, schedules)
    }
  }
}

export const backupService = new BackupService()
