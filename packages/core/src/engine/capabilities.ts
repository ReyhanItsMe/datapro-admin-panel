import type { DatabaseEngineId } from '@datapro/contracts'

/**
 * Kemampuan yang bisa dimiliki sebuah engine database.
 *
 * Sebelum modul ini ada, keputusan "engine ini bisa apa" tersebar sebagai
 * perbandingan string di **167 tempat** (98 di `apps/server`, 69 di
 * `apps/web`). Sekarang tabelnya satu, dan server maupun web membaca dari
 * sumber yang sama.
 */
export type EngineCapability =
  /** Menerima kueri SQL lewat editor kueri. */
  | 'structuredSql'
  /** Editor tabel terstruktur (ubah baris/kolom tanpa menulis SQL). */
  | 'tableEditor'
  /** Membandingkan skema antar koneksi. */
  | 'schemaDiff'
  /** Daftar/buat/hapus akun level engine. */
  | 'userManagement'
  /** Akun engine dibatasi per host (khas MySQL/MariaDB). */
  | 'userHostScope'
  /** Daftar collation & character set. */
  | 'collations'
  /** Daftar routine (procedure/function) dan trigger. */
  | 'routinesAndTriggers'
  /** Daftar sesi/koneksi aktif di server database. */
  | 'sessionList'
  /** Bisa membatalkan kueri yang sedang berjalan dari sisi server database. */
  | 'serverSideCancel'
  /** Dump memakai binary resmi (mysqldump/pg_dump/mongodump). */
  | 'nativeBackup'
  /** Dump memakai adapter aplikasi (SELECT → INSERT/JSON). */
  | 'logicalBackup'
  /** Kueri berbasis dokumen JSON. */
  | 'jsonDocuments'
  /** Perintah gaya CLI (Redis). */
  | 'keyValueCommands'
  /** Lebih dari satu database/schema dalam satu koneksi. */
  | 'multiDatabase'
  /** Metadata foreign key (dipakai visualisasi relasi/ERD). */
  | 'foreignKeys'

export const CAPABILITY_LABELS: Record<EngineCapability, string> = {
  structuredSql: 'Kueri SQL',
  tableEditor: 'Table Editor',
  schemaDiff: 'Schema Diff',
  userManagement: 'Manajemen user engine',
  userHostScope: 'Akun per host',
  collations: 'Collation & charset',
  routinesAndTriggers: 'Routine & trigger',
  sessionList: 'Daftar sesi aktif',
  serverSideCancel: 'Pembatalan kueri sisi server',
  nativeBackup: 'Backup native (binary)',
  logicalBackup: 'Backup logis (adapter)',
  jsonDocuments: 'Dokumen JSON',
  keyValueCommands: 'Perintah key-value',
  multiDatabase: 'Multi-database',
  foreignKeys: 'Metadata foreign key',
}

const SQL_CAPABILITIES: readonly EngineCapability[] = [
  'structuredSql',
  'tableEditor',
  'schemaDiff',
  'collations',
  'routinesAndTriggers',
  'sessionList',
  'logicalBackup',
  'foreignKeys',
]

/**
 * Tabel kemampuan per engine. Nilainya diturunkan dari perilaku kode yang
 * sudah ada (bukan asumsi): mis. SQLite memang menolak manajemen user dan
 * `nativeBackup`, sedangkan Redis memakai slot DB numerik sehingga tidak punya
 * `multiDatabase` berbasis nama.
 */
export const ENGINE_CAPABILITIES: Record<
  DatabaseEngineId,
  readonly EngineCapability[]
> = {
  sqlite: [...SQL_CAPABILITIES],
  mysql: [
    ...SQL_CAPABILITIES,
    'userManagement',
    'userHostScope',
    'nativeBackup',
    'multiDatabase',
    'serverSideCancel',
  ],
  mariadb: [
    ...SQL_CAPABILITIES,
    'userManagement',
    'userHostScope',
    'nativeBackup',
    'multiDatabase',
    'serverSideCancel',
  ],
  postgresql: [
    ...SQL_CAPABILITIES,
    'userManagement',
    'nativeBackup',
    'multiDatabase',
    'serverSideCancel',
  ],
  mongodb: [
    'userManagement',
    'sessionList',
    'nativeBackup',
    'logicalBackup',
    'jsonDocuments',
    'multiDatabase',
  ],
  redis: [
    'userManagement',
    'sessionList',
    'logicalBackup',
    'keyValueCommands',
    'multiDatabase',
  ],
}

export class EngineCapabilityError extends Error {
  readonly engine: string
  readonly capability: EngineCapability

  constructor(engine: string, capability: EngineCapability, message?: string) {
    super(
      message ??
        `Engine "${engine}" tidak mendukung ${CAPABILITY_LABELS[capability]}.`,
    )
    this.name = 'EngineCapabilityError'
    this.engine = engine
    this.capability = capability
  }
}

/** Daftar kemampuan sebuah engine (aman untuk nama engine tak dikenal). */
export function capabilitiesOf(engine: string): EngineCapability[] {
  return [...(ENGINE_CAPABILITIES[engine as DatabaseEngineId] ?? [])]
}

export function supports(
  engine: string | undefined | null,
  capability: EngineCapability,
): boolean {
  if (!engine) return false
  return capabilitiesOf(engine).includes(capability)
}

/** Lempar `EngineCapabilityError` bila engine tidak punya kemampuan tersebut. */
export function assertCapability(
  engine: string,
  capability: EngineCapability,
  message?: string,
): void {
  if (!supports(engine, capability)) {
    throw new EngineCapabilityError(engine, capability, message)
  }
}

/** Semua engine yang punya kemampuan tertentu (untuk pesan/dokumentasi). */
export function enginesSupporting(capability: EngineCapability): DatabaseEngineId[] {
  return (Object.keys(ENGINE_CAPABILITIES) as DatabaseEngineId[]).filter((engine) =>
    ENGINE_CAPABILITIES[engine].includes(capability),
  )
}

export interface CapabilityMatrixRow {
  engine: DatabaseEngineId
  capabilities: Record<EngineCapability, boolean>
}

/** Matriks lengkap (engine × kemampuan) untuk tabel centang di UI/dokumentasi. */
export function capabilityMatrix(): CapabilityMatrixRow[] {
  const all = Object.keys(CAPABILITY_LABELS) as EngineCapability[]
  return (Object.keys(ENGINE_CAPABILITIES) as DatabaseEngineId[]).map((engine) => {
    const owned = new Set(ENGINE_CAPABILITIES[engine])
    const capabilities = {} as Record<EngineCapability, boolean>
    for (const capability of all) capabilities[capability] = owned.has(capability)
    return { engine, capabilities }
  })
}
