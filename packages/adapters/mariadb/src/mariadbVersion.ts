/**
 * Deteksi versi & kapabilitas server MariaDB.
 *
 * MariaDB memakai protokol wire MySQL, tetapi dialek SQL-nya berbeda pada
 * beberapa titik penting (JSON sebagai alias LONGTEXT, `RETURNING` baru ada
 * sejak 10.5, `sys` schema baru ada sejak 10.6, dst). Supaya UI tidak
 * menawarkan fitur yang tidak didukung server target, adapter mendeteksi
 * versi saat `connect()` lalu menyimpan matriks kapabilitas per koneksi.
 */

export interface MariadbVersion {
  major: number
  minor: number
  patch: number
  /** Versi asli yang dilaporkan `SELECT VERSION()`. */
  raw: string
  /** Label siap tampil, mis. `MariaDB 10.11.6`. */
  label: string
}

export interface MariadbCapabilities {
  /** Tipe `JSON` asli (bukan alias LONGTEXT) — MariaDB 10.2.7+. */
  supportsJsonType: boolean
  /** Constraint `CHECK` benar-benar ditegakkan — MariaDB 10.2.1+. */
  supportsCheckConstraints: boolean
  /** Window function (`ROW_NUMBER`, `LAG`, …) — MariaDB 10.2+. */
  supportsWindowFunctions: boolean
  /** `WITH SYSTEM VERSIONING` untuk tabel temporal — MariaDB 10.3+. */
  supportsSystemVersioning: boolean
  /** `INSERT … RETURNING` — MariaDB 10.5+. */
  supportsReturning: boolean
  /** Skema `sys` tersedia bawaan — MariaDB 10.6+. */
  hasSysSchema: boolean
  /** Atomic DDL (`CREATE/DROP` satu statement) — MariaDB 10.6+. */
  supportsAtomicDdl: boolean
}

/** Skema sistem MariaDB yang disembunyikan dari explorer kecuali dipilih eksplisit. */
export const MARIADB_SYSTEM_SCHEMAS = new Set([
  'information_schema',
  'mysql',
  'performance_schema',
  'sys',
  'metrics_schema',
  'inspection_schema',
])

/** Port default server MariaDB. */
export const MARIADB_DEFAULT_PORT = 3306

const VERSION_PATTERN = /(\d{1,2})\.(\d{1,2})\.(\d{1,3})/u

/**
 * MariaDB sering melaporkan versi dengan awalan kompatibilitas
 * (`5.5.5-10.6.16-MariaDB-0ubuntu0.22.04.1`) supaya klien MySQL lama tetap
 * jalan. Awalan itu dibuang sebelum versi sebenarnya dibaca.
 */
export function parseMariadbVersion(raw: string): MariadbVersion {
  const normalized = raw
    .trim()
    .replace(/^5\.5\.5-/u, '')
    .replace(/\s*-\s*mariadb.*$/iu, '')

  const match = VERSION_PATTERN.exec(normalized)
  if (!match) {
    return { major: 0, minor: 0, patch: 0, raw, label: raw.trim() || 'MariaDB' }
  }

  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])

  return {
    major,
    minor,
    patch,
    raw,
    label: `MariaDB ${major}.${minor}.${patch}`,
  }
}

function atLeast(
  version: MariadbVersion,
  major: number,
  minor: number,
  patch = 0,
): boolean {
  if (version.major !== major) return version.major > major
  if (version.minor !== minor) return version.minor > minor
  return version.patch >= patch
}

export function describeMariadbCapabilities(
  version: MariadbVersion,
): MariadbCapabilities {
  return {
    supportsJsonType: atLeast(version, 10, 2, 7),
    supportsCheckConstraints: atLeast(version, 10, 2, 1),
    supportsWindowFunctions: atLeast(version, 10, 2),
    supportsSystemVersioning: atLeast(version, 10, 3),
    supportsReturning: atLeast(version, 10, 5),
    hasSysSchema: atLeast(version, 10, 6),
    supportsAtomicDdl: atLeast(version, 10, 6),
  }
}
