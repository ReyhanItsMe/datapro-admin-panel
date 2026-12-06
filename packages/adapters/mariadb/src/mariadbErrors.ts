/**
 * Pemetaan error MariaDB/mysql2 ke pesan Bahasa Indonesia yang bisa
 * ditindaklanjuti pengguna. Error asli tetap dilempar sebagai `cause` supaya
 * detail teknis tidak hilang dari log.
 */

const ERROR_MESSAGES: Record<string, string> = {
  ER_ACCESS_DENIED_ERROR:
    'Akses ditolak: periksa kembali username/password MariaDB dan host yang diizinkan (GRANT).',
  ER_DBACCESS_DENIED_ERROR:
    'Pengguna MariaDB tidak memiliki hak akses ke database tersebut.',
  ER_BAD_DB_ERROR: 'Database tidak ditemukan di server MariaDB.',
  ER_NO_SUCH_TABLE: 'Tabel tidak ditemukan di database tersebut.',
  ER_DUP_ENTRY: 'Data duplikat: nilai kunci unik sudah dipakai baris lain.',
  ER_NO_REFERENCED_ROW_2:
    'Foreign key ditolak: baris induk yang dirujuk tidak ada.',
  ER_ROW_IS_REFERENCED_2:
    'Baris tidak bisa dihapus karena masih dirujuk foreign key tabel lain.',
  ER_TABLEACCESS_DENIED_ERROR:
    'Pengguna MariaDB tidak memiliki hak untuk operasi tersebut pada tabel ini.',
  ER_LOCK_WAIT_TIMEOUT:
    'Transaksi menunggu lock terlalu lama. Coba lagi setelah transaksi lain selesai.',
  ER_LOCK_DEADLOCK:
    'Terjadi deadlock di server. Ulangi transaksi setelah meninjau query yang berjalan.',
  ER_PARSE_ERROR: 'Sintaks SQL ditolak parser MariaDB.',
  ER_READ_ONLY:
    'Server MariaDB dalam mode read-only (mis. replika), operasi tulis ditolak.',
  ER_USER_LIMIT_REACHED:
    'Batas koneksi pengguna MariaDB tercapai. Tutup sesi lain atau naikkan max_user_connections.',
  PROTOCOL_CONNECTION_LOST:
    'Koneksi ke server MariaDB terputus. Hubungkan ulang koneksi ini.',
  ECONNREFUSED:
    'Server MariaDB menolak koneksi. Pastikan host/port benar dan server berjalan.',
  ETIMEDOUT:
    'Koneksi ke server MariaDB timeout. Periksa jaringan, firewall, atau bind-address.',
  ENOTFOUND: 'Host MariaDB tidak dapat di-resolve. Periksa nama host/DNS.',
  CERT_HAS_EXPIRED:
    'Sertifikat TLS server MariaDB kedaluwarsa. Perbarui sertifikat atau sesuaikan CA.',
  DEPTH_ZERO_SELF_SIGNED_CERT:
    'Sertifikat TLS server MariaDB self-signed. Tambahkan CA-nya atau matikan verifikasi.',
}

const SHELL_ERROR_MARKERS: Array<[RegExp, string]> = [
  [/access denied/iu, ERROR_MESSAGES.ER_ACCESS_DENIED_ERROR],
  [/unknown database/iu, ERROR_MESSAGES.ER_BAD_DB_ERROR],
  [/duplicate entry/iu, ERROR_MESSAGES.ER_DUP_ENTRY],
  [/connect econnrefused/iu, ERROR_MESSAGES.ECONNREFUSED],
  [/etimedout/iu, ERROR_MESSAGES.ETIMEDOUT],
  [/unknown host|enotfound/iu, ERROR_MESSAGES.ENOTFOUND],
]

function codeOf(error: unknown): string {
  if (typeof error !== 'object' || error === null) return ''
  const candidate = error as { code?: unknown; errno?: unknown }
  if (typeof candidate.code === 'string') return candidate.code
  if (typeof candidate.errno === 'number') {
    return `errno:${candidate.errno}`
  }
  return ''
}

const ERRNO_MESSAGES: Record<number, string> = {
  1044: ERROR_MESSAGES.ER_DBACCESS_DENIED_ERROR,
  1045: ERROR_MESSAGES.ER_ACCESS_DENIED_ERROR,
  1049: ERROR_MESSAGES.ER_BAD_DB_ERROR,
  1062: ERROR_MESSAGES.ER_DUP_ENTRY,
  1142: ERROR_MESSAGES.ER_TABLEACCESS_DENIED_ERROR,
  1146: ERROR_MESSAGES.ER_NO_SUCH_TABLE,
  1205: ERROR_MESSAGES.ER_LOCK_WAIT_TIMEOUT,
  1213: ERROR_MESSAGES.ER_LOCK_DEADLOCK,
  1290: ERROR_MESSAGES.ER_READ_ONLY,
  1451: ERROR_MESSAGES.ER_ROW_IS_REFERENCED_2,
  1452: ERROR_MESSAGES.ER_NO_REFERENCED_ROW_2,
}

export function mapMariadbError(error: unknown, fallback: string): string {
  const code = codeOf(error)
  if (code in ERROR_MESSAGES) return ERROR_MESSAGES[code]

  if (code.startsWith('errno:')) {
    const errno = Number(code.slice('errno:'.length))
    const byErrno = ERRNO_MESSAGES[errno]
    if (byErrno) return byErrno
  }

  const message = error instanceof Error ? error.message : String(error ?? '')
  for (const [pattern, mapped] of SHELL_ERROR_MARKERS) {
    if (pattern.test(message)) return mapped
  }

  return fallback
}
