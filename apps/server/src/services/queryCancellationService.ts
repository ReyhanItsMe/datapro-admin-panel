import { QueryEngine, supports } from '@datapro/core'
import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'

/**
 * Pembungkus tipis di atas `QueryEngine` milik `@datapro/core`.
 *
 * Registri, batas waktu, dan mekanisme pembatalan ada di paket core (teruji
 * tanpa Fastify). Yang tersisa di sini hanya bagian yang butuh koneksi
 * database: `KILL QUERY` untuk MySQL/MariaDB dan `pg_cancel_backend()` untuk
 * PostgreSQL, dijaga oleh kemampuan `serverSideCancel`.
 */
const queryEngine = new QueryEngine()

class QueryCancellationService {
  /** Registri global kueri aktif (dipakai juga oleh lifecycle saat shutdown). */
  readonly engine = queryEngine

  async runWithTimeoutAndCancel<T>(
    queryId: string,
    connectionId: string,
    timeoutMs: number | undefined,
    runner: () => Promise<T>,
  ): Promise<T> {
    return queryEngine.run({ queryId, connectionId, timeoutMs, runner })
  }

  async cancel(
    config: RuntimeConfig,
    connectionId: string,
    queryId: string,
  ): Promise<{ cancelled: boolean; message: string }> {
    const outcome = queryEngine.cancel(queryId, connectionId)
    if (!outcome.cancelled) {
      return {
        cancelled: false,
        message: 'Query sudah selesai atau tidak ditemukan.',
      }
    }

    // Pembatalan sisi klien sudah terjadi; ini upaya terbaik agar server
    // database ikut menghentikan pekerjaannya.
    try {
      const { adapter, record } = connectionService.getConnectedAdapter(
        config,
        connectionId,
      )
      if (!supports(record.engine, 'serverSideCancel')) return this.ok()

      if (record.engine === 'postgresql') {
        await adapter.executeQuery(
          connectionId,
          `SELECT pg_cancel_backend(pid)
           FROM pg_stat_activity
           WHERE datname = current_database()
             AND state = 'active'
             AND pid <> pg_backend_pid();`,
        )
      } else {
        const list = await adapter.executeQuery(connectionId, 'SHOW PROCESSLIST;')
        const targetRow = list.rows.find(
          (row) =>
            String(row.Command ?? '').toLowerCase() === 'query' &&
            Number(row.Id) > 0,
        )
        if (targetRow?.Id) {
          await adapter.executeQuery(
            connectionId,
            `KILL QUERY ${Number(targetRow.Id)};`,
          )
        }
      }
    } catch {
      // Best-effort: promise milik klien sudah dibatalkan di atas.
    }

    return this.ok()
  }

  private ok(): { cancelled: boolean; message: string } {
    return {
      cancelled: true,
      message: 'Permintaan pembatalan query dikirim.',
    }
  }
}

export const queryCancellationService = new QueryCancellationService()
