import fs from 'node:fs'
import path from 'node:path'
import type { DatabaseEngineId } from '@datapro/contracts'
import type { RuntimeConfig } from '../config/authConfig.js'
import { resolveStorageDir } from './settingsService.js'

export interface QueryHistoryRecord {
  id: string
  connectionId: string
  connectionName: string
  engine: DatabaseEngineId
  database?: string
  sqlText: string
  durationMs: number
  rowCount: number
  executedAt: string
  ok: boolean
  errorMessage?: string
}

export class QueryHistoryService {
  private getFile(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'query-history.json')
  }

  list(config: RuntimeConfig): QueryHistoryRecord[] {
    const filePath = this.getFile(config)
    if (!fs.existsSync(filePath)) return []
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
      return Array.isArray(parsed) ? (parsed as QueryHistoryRecord[]) : []
    } catch {
      return []
    }
  }

  record(
    config: RuntimeConfig,
    entry: Omit<QueryHistoryRecord, 'id' | 'executedAt'>,
  ): QueryHistoryRecord {
    const current = this.list(config)
    const created: QueryHistoryRecord = {
      ...entry,
      id: `qh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      executedAt: new Date().toISOString(),
    }
    const next = [created, ...current].slice(0, 100)
    const filePath = this.getFile(config)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    return created
  }

  clear(config: RuntimeConfig): void {
    const filePath = this.getFile(config)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, '[]\n', 'utf8')
  }
}

export const queryHistoryService = new QueryHistoryService()
