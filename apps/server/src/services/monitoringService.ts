import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { supports } from '@datapro/core'
import {
  ActivityLogBuffer,
  CpuSampler,
  RollingWindow,
  memoryPercent,
  toMegabytes,
  type ActivityLogEntry,
  type CpuSampleDeps,
  type SeriesSummary,
} from '@datapro/monitoring'
import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'
import { resolveStorageDir } from './settingsService.js'

export interface MonitoringSessionEntry {
  connectionId: string
  connectionName: string
  engine: string
  sessionId: string
  user: string
  database: string
  state: string
  command: string
}

export type MonitoringLogEntry = ActivityLogEntry

export interface MonitoringDeviceInfo {
  hostname: string
  osType: string
  osRelease: string
  arch: string
  cpuModel: string
  cpuCores: number
  loadAvg: [number, number, number]
}

export interface MonitoringRuntimeInfo {
  nodeVersion: string
  v8Version: string
  pid: number
  heapUsedMb: number
  heapTotalMb: number
  externalMb: number
  rssMb: number
  uptimeSeconds: number
  platform: string
}

export interface MonitoringStorageInfo {
  storageDir: string
  storageUsedBytes: number
  backupsUsedBytes: number
  sqliteUsedBytes: number
  diskTotalBytes: number
  diskUsedBytes: number
  diskFreeBytes: number
  diskUsedPercent: number
}

export interface MonitoringSnapshot {
  cpuPercent: number
  memoryMb: number
  systemMemoryUsedMb: number
  systemMemoryTotalMb: number
  systemMemoryPercent: number
  activeSessions: number
  connectedConnections: number
  totalConnections: number
  uptimeSeconds: number
  platform: string
  nodeVersion: string
  sampledAt: string
  device: MonitoringDeviceInfo
  runtime: MonitoringRuntimeInfo
  storage: MonitoringStorageInfo
  sessions: MonitoringSessionEntry[]
  logs: MonitoringLogEntry[]
  /** Ringkasan 30 sampel CPU terakhir (dihitung `@datapro/monitoring`). */
  performance: {
    samples: number
    cpuAveragePercent: number
    cpuPeakPercent: number
    cpuP95Percent: number
  }
}

function getDirSizeBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0
  let total = 0
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name)
      if (entry.isDirectory()) {
        total += getDirSizeBytes(fullPath)
      } else if (entry.isFile()) {
        try {
          total += fs.statSync(fullPath).size
        } catch {
          // ignore transient file
        }
      }
    }
  } catch {
    return total
  }
  return total
}

/**
 * Sumber data untuk `CpuSampler` (@datapro/monitoring). Dipisah sebagai
 * konstanta agar mudah diganti saat unit test.
 */
const cpuSampleDeps: CpuSampleDeps = {
  readCpuTotals: () => {
    const cpus = os.cpus()
    let idle = 0
    let total = 0
    for (const cpu of cpus) {
      idle += cpu.times.idle
      total +=
        cpu.times.user +
        cpu.times.nice +
        cpu.times.sys +
        cpu.times.idle +
        cpu.times.irq
    }
    return { idle, total }
  },
  readProcessUsage: () => process.cpuUsage(),
  readLoadAverage: () => os.loadavg()[0] ?? 0,
  readCpuCount: () => os.cpus().length,
  now: () => Date.now(),
}

class MonitoringService {
  private readonly logBuffer = new ActivityLogBuffer({ limit: 100 })
  private readonly cpuSampler = new CpuSampler(cpuSampleDeps)
  /** 30 sampel CPU terakhir untuk ringkasan rata-rata/puncak. */
  private readonly cpuHistory = new RollingWindow(30)

  recordLog(
    level: MonitoringLogEntry['level'],
    source: string,
    message: string,
  ): void {
    this.logBuffer.record(level, source, message)
  }

  clearLogs(): void {
    this.logBuffer.clear()
  }

  private get logs(): MonitoringLogEntry[] {
    return this.logBuffer.list()
  }

  private sampleCpu(): { percent: number; performance: SeriesSummary } {
    const sample = this.cpuSampler.sample()
    this.cpuHistory.push(sample.percent)
    return { percent: sample.percent, performance: this.cpuHistory.summary() }
  }

  private getStorageInfo(config: RuntimeConfig): MonitoringStorageInfo {
    const storageDir = resolveStorageDir(config)
    fs.mkdirSync(storageDir, { recursive: true })
    const storageUsedBytes = getDirSizeBytes(storageDir)
    const backupsUsedBytes = getDirSizeBytes(path.join(storageDir, 'backups'))
    const sqliteUsedBytes = getDirSizeBytes(path.join(storageDir, 'sqlite'))

    let diskTotalBytes: number
    let diskFreeBytes: number
    try {
      const stat = fs.statfsSync(storageDir)
      diskTotalBytes = Number(stat.blocks) * Number(stat.bsize)
      diskFreeBytes = Number(stat.bavail) * Number(stat.bsize)
    } catch {
      diskTotalBytes = 0
      diskFreeBytes = 0
    }
    const diskUsedBytes = Math.max(0, diskTotalBytes - diskFreeBytes)
    const diskUsedPercent =
      diskTotalBytes > 0
        ? Math.round((diskUsedBytes / diskTotalBytes) * 1000) / 10
        : 0

    return {
      storageDir,
      storageUsedBytes,
      backupsUsedBytes,
      sqliteUsedBytes,
      diskTotalBytes,
      diskUsedBytes,
      diskFreeBytes,
      diskUsedPercent,
    }
  }

  async getSnapshot(config: RuntimeConfig): Promise<MonitoringSnapshot> {
    const cpu = this.sampleCpu()
    const profiles = connectionService.list(config)
    const connected = profiles.filter((p) => p.status === 'connected')
    const sessions: MonitoringSessionEntry[] = []

    for (const profile of connected) {
      // Engine tanpa kemampuan daftar sesi tidak diproses sama sekali.
      if (!supports(profile.engine, 'sessionList')) continue
      const adapter = connectionService.getAdapter(profile.engine)
      if (!adapter) continue

      try {
        if (profile.engine === 'postgresql') {
          const res = await adapter.executeQuery(
            profile.id,
            `SELECT pid::text AS sid,
                    COALESCE(usename, '') AS usr,
                    COALESCE(datname, '') AS db,
                    COALESCE(state, 'idle') AS st,
                    LEFT(COALESCE(query, ''), 120) AS cmd
             FROM pg_stat_activity
             WHERE datname IS NOT NULL
             ORDER BY pid DESC
             LIMIT 20`,
            { limit: 20 },
          )
          for (const row of res.rows) {
            sessions.push({
              connectionId: profile.id,
              connectionName: profile.name,
              engine: profile.engine,
              sessionId: String(row.sid ?? '-'),
              user: String(row.usr ?? '-'),
              database: String(row.db ?? profile.database),
              state: String(row.st ?? 'active'),
              command: String(row.cmd ?? ''),
            })
          }
        } else if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
          const res = await adapter.executeQuery(
            profile.id,
            'SHOW PROCESSLIST',
            { limit: 25 },
          )
          for (const row of res.rows) {
            sessions.push({
              connectionId: profile.id,
              connectionName: profile.name,
              engine: profile.engine,
              sessionId: String(row.Id ?? row.id ?? '-'),
              user: String(row.User ?? row.user ?? '-'),
              database: String(row.db ?? row.Db ?? profile.database),
              state: String(row.State ?? row.Command ?? 'Sleep'),
              command: String(row.Info ?? row.Command ?? '').slice(0, 120),
            })
          }
        } else if (profile.engine === 'redis') {
          const res = await adapter.executeQuery(profile.id, 'CLIENT LIST', {
            limit: 20,
          })
          const raw = String(res.rows[0]?.result ?? '')
          const lines = raw
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 20)
          for (const line of lines) {
            const idMatch = line.match(/\bid=(\S+)/)
            const userMatch = line.match(/\buser=(\S+)/)
            const dbMatch = line.match(/\bdb=(\S+)/)
            const cmdMatch = line.match(/\bcmd=(\S+)/)
            sessions.push({
              connectionId: profile.id,
              connectionName: profile.name,
              engine: profile.engine,
              sessionId: idMatch?.[1] ?? 'redis-client',
              user: userMatch?.[1] ?? 'default',
              database: `db${dbMatch?.[1] ?? '0'}`,
              state: 'connected',
              command: cmdMatch?.[1] ?? 'idle',
            })
          }
        } else if (profile.engine === 'mongodb') {
          sessions.push({
            connectionId: profile.id,
            connectionName: profile.name,
            engine: profile.engine,
            sessionId: profile.id,
            user: profile.username || 'anonymous',
            database: profile.database,
            state: 'connected',
            command: 'MongoClient pool active',
          })
        } else {
          sessions.push({
            connectionId: profile.id,
            connectionName: profile.name,
            engine: profile.engine,
            sessionId: 'local-file',
            user: 'local',
            database: profile.filePath ?? profile.database,
            state: 'connected',
            command: 'In-memory SQLite handle',
          })
        }
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Gagal membaca sesi aktif.'
        this.recordLog('warn', profile.name, msg)
      }
    }

    const totalMemBytes = os.totalmem()
    const freeMemBytes = os.freemem()
    const usedMemBytes = Math.max(0, totalMemBytes - freeMemBytes)
    const memUsage = process.memoryUsage()
    const cpus = os.cpus()
    const loads = os.loadavg()
    const uptimeSeconds = Math.floor(process.uptime())
    const rssMb = Math.round(memUsage.rss / (1024 * 1024))

    return {
      cpuPercent: cpu.percent,
      memoryMb: rssMb,
      systemMemoryUsedMb: Math.round(toMegabytes(usedMemBytes)),
      systemMemoryTotalMb: Math.round(toMegabytes(totalMemBytes)),
      systemMemoryPercent: memoryPercent(usedMemBytes, totalMemBytes),
      activeSessions: sessions.length,
      connectedConnections: connected.length,
      totalConnections: profiles.length,
      uptimeSeconds,
      platform: `${os.platform()} ${os.arch()}`,
      nodeVersion: process.version,
      sampledAt: new Date().toISOString(),
      device: {
        hostname: os.hostname(),
        osType: os.type(),
        osRelease: os.release(),
        arch: os.arch(),
        cpuModel: cpus[0]?.model?.trim() || 'Unknown CPU',
        cpuCores: cpus.length,
        loadAvg: [
          Math.round(loads[0] * 100) / 100,
          Math.round(loads[1] * 100) / 100,
          Math.round(loads[2] * 100) / 100,
        ],
      },
      runtime: {
        nodeVersion: process.version,
        v8Version: process.versions.v8,
        pid: process.pid,
        heapUsedMb: Math.round(memUsage.heapUsed / (1024 * 1024)),
        heapTotalMb: Math.round(memUsage.heapTotal / (1024 * 1024)),
        externalMb: Math.round(memUsage.external / (1024 * 1024)),
        rssMb,
        uptimeSeconds,
        platform: `${os.platform()} ${os.arch()}`,
      },
      storage: this.getStorageInfo(config),
      sessions,
      logs: this.logs,
      performance: {
        samples: cpu.performance.count,
        cpuAveragePercent: cpu.performance.mean,
        cpuPeakPercent: cpu.performance.max,
        cpuP95Percent: cpu.performance.p95,
      },
    }
  }
}

export const monitoringService = new MonitoringService()
