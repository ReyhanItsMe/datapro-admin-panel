import { CheckCircle2, ShieldAlert } from 'lucide-react'

interface BackupVerifyBadgeProps {
  verified: boolean
  checksum?: string
}

/** Badge status verifikasi checksum SHA-256 sebuah snapshot backup. */
export function BackupVerifyBadge({ verified, checksum }: BackupVerifyBadgeProps) {
  if (verified) {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400"
        title={checksum ? `SHA-256: ${checksum}` : 'Checksum terverifikasi'}
      >
        <CheckCircle2 className="h-3 w-3" />
        Verified
      </span>
    )
  }

  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400"
      title="Checksum belum terverifikasi"
    >
      <ShieldAlert className="h-3 w-3" />
      Unverified
    </span>
  )
}
