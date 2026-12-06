import { formatBytes, formatDateTimeId } from '@datapro/shared'
import type { BackupSnapshotDto } from '../../types/api'

/**
 * `formatBytes` kini berasal dari `@datapro/shared` (dipakai juga oleh
 * Dashboard & Monitoring). Di-re-export agar import lama tetap valid.
 */
export { formatBytes }

/** Tanggal backup dalam format lokal Indonesia. */
export const formatBackupTimestamp = formatDateTimeId

/** Ringkasan satu baris untuk kartu snapshot backup. */
export function describeBackup(snapshot: BackupSnapshotDto): string {
  return [
    `${snapshot.connectionName} (${snapshot.database})`,
    `${snapshot.tablesCount} objek`,
    formatBytes(snapshot.sizeBytes),
    formatBackupTimestamp(snapshot.createdAt),
  ].join(' · ')
}

/** Potong checksum SHA-256 agar tetap terbaca di UI. */
export function shortChecksum(checksum: string): string {
  if (checksum.length <= 16) return checksum
  return `${checksum.slice(0, 8)}…${checksum.slice(-6)}`
}
