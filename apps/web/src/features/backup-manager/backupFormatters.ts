import type { BackupSnapshotDto } from '../../types/api'

/** Format byte menjadi label ringkas (B/KB/MB/GB) untuk daftar backup. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

/** Tanggal backup dalam format lokal Indonesia. */
export function formatBackupTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) return isoTimestamp
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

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
