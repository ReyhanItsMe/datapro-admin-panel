import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'

interface ActiveQueryEntry {
  queryId: string
  connectionId: string
  startedAt: number
  cancelled: boolean
  rejectActive?: (reason: Error) => void
}

class QueryCancellationService {
  private readonly activeQueries = new Map<string, ActiveQueryEntry>()

  async runWithTimeoutAndCancel<T>(
    queryId: string,
    connectionId: string,
    timeoutMs: number | undefined,
    runner: () => Promise<T>,
  ): Promise<T> {
    const entry: ActiveQueryEntry = {
      queryId,
      connectionId,
      startedAt: Date.now(),
      cancelled: false,
    }
    this.activeQueries.set(queryId, entry)

    let timer: ReturnType<typeof setTimeout> | undefined

    try {
      const abortPromise = new Promise<never>((_resolve, reject) => {
        entry.rejectActive = reject
        if (timeoutMs && timeoutMs > 0) {
          timer = setTimeout(() => {
            entry.cancelled = true
            reject(
              new Error(
                `Eksekusi query melewati batas waktu (${Math.round(timeoutMs / 1000)} detik).`,
              ),
            )
          }, timeoutMs)
          timer.unref()
        }
      })

      return await Promise.race([runner(), abortPromise])
    } finally {
      if (timer) clearTimeout(timer)
      this.activeQueries.delete(queryId)
    }
  }

  async cancel(
    config: RuntimeConfig,
    connectionId: string,
    queryId: string,
  ): Promise<{ cancelled: boolean; message: string }> {
    const entry = this.activeQueries.get(queryId)
    if (!entry || entry.connectionId !== connectionId) {
      return {
        cancelled: false,
        message: 'Query sudah selesai atau tidak ditemukan.',
      }
    }

    entry.cancelled = true
    entry.rejectActive?.(new Error('Eksekusi query dibatalkan oleh pengguna.'))
    this.activeQueries.delete(queryId)

    // Best-effort server-side cancellation for MySQL/MariaDB/PostgreSQL
    try {
      const { adapter, record } = connectionService.getConnectedAdapter(
        config,
        connectionId,
      )
      if (record.engine === 'postgresql') {
        await adapter.executeQuery(
          connectionId,
          `SELECT pg_cancel_backend(pid)
           FROM pg_stat_activity
           WHERE datname = current_database()
             AND state = 'active'
             AND pid <> pg_backend_pid();`,
        )
      } else if (record.engine === 'mysql' || record.engine === 'mariadb') {
        const list = await adapter.executeQuery(
          connectionId,
          'SHOW PROCESSLIST;',
        )
        const targetRow = list.rows.find(
          (r) =>
            String(r.Command ?? '').toLowerCase() === 'query' &&
            Number(r.Id) > 0,
        )
        if (targetRow?.Id) {
          await adapter.executeQuery(
            connectionId,
            `KILL QUERY ${Number(targetRow.Id)};`,
          )
        }
      }
    } catch {
      // Best-effort cancellation; client promise is already aborted
    }

    return {
      cancelled: true,
      message: 'Permintaan pembatalan query dikirim.',
    }
  }
}

export const queryCancellationService = new QueryCancellationService()
