/**
 * Daftar izin plugin yang dikenal host.
 *
 * Host (`pluginLoaderService`) hanya melayani RPC untuk izin di daftar ini.
 * Karena izin divalidasi sebagai enum tertutup, salah ketik seperti
 * `"metadata:readd"` kini **ditolak saat registrasi**, bukan diam-diam
 * menghasilkan plugin tanpa akses.
 */

export const PERMISSIONS = {
  /** Baca metadata koneksi + kueri baca (SELECT/PRAGMA/SHOW/EXPLAIN). */
  METADATA_READ: 'metadata:read',
  /** Jalankan kueri apa pun (termasuk DML/DDL) pada koneksi yang terhubung. */
  QUERY_EXECUTE: 'query:execute',
  /** Baca/tulis penyimpanan pribadi plugin (kuota 256 KB). */
  STORAGE_PLUGIN: 'storage:plugin',
  /** Tulis entri ke log aktivitas aplikasi. */
  MONITORING_WRITE: 'monitoring:write',
  /** Tampilkan panel plugin di halaman Plugins. */
  UI_PANEL: 'ui:panel',
  /** Kontribusi aksi format SQL di editor kueri (dipakai plugin builtin). */
  EDITOR_FORMAT: 'editor:format',
  /** Kontribusi panel ERD di halaman Structure. */
  UI_STRUCTURE_ERD: 'ui:structure-erd',
  /** Widget mengambang di seluruh halaman aplikasi (mis. music player). */
  UI_FLOATING_WIDGET: 'ui:floating-widget',
  /** Menjembatani engine NoSQL lewat query JSON/CLI. */
  ADAPTER_NOSQL: 'adapter:nosql',
  /** Membaca berkas media yang disimpan di folder plugin sendiri. */
  FILESYSTEM_PLUGIN_AUDIO: 'filesystem:plugin-audio',
} as const

export type PluginPermission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export const KNOWN_PERMISSIONS: readonly PluginPermission[] = Object.values(
  PERMISSIONS,
)

/** Penjelasan singkat per izin — dipakai dialog persetujuan & pesan galat. */
export const PERMISSION_DESCRIPTIONS: Record<PluginPermission, string> = {
  [PERMISSIONS.METADATA_READ]:
    'Membaca daftar koneksi, metadata tabel, dan menjalankan kueri baca (SELECT/SHOW/PRAGMA/EXPLAIN).',
  [PERMISSIONS.QUERY_EXECUTE]:
    'Menjalankan kueri tulis pada koneksi yang sedang terhubung (INSERT/UPDATE/DELETE/DDL).',
  [PERMISSIONS.STORAGE_PLUGIN]:
    'Menyimpan data kecil milik plugin sendiri (kuota 256 KB, terpisah per plugin).',
  [PERMISSIONS.MONITORING_WRITE]:
    'Menulis entri ke log aktivitas aplikasi (maksimal 400 karakter per entri).',
  [PERMISSIONS.UI_PANEL]: 'Menampilkan panel antarmuka di halaman Plugins.',
  [PERMISSIONS.EDITOR_FORMAT]:
    'Menyediakan aksi perapian (format) SQL di editor kueri.',
  [PERMISSIONS.UI_STRUCTURE_ERD]:
    'Menampilkan panel visualisasi relasi di halaman Structure.',
  [PERMISSIONS.UI_FLOATING_WIDGET]:
    'Menampilkan widget mengambang di seluruh halaman aplikasi.',
  [PERMISSIONS.ADAPTER_NOSQL]:
    'Menjembatani engine NoSQL (MongoDB/Redis) lewat kueri JSON/CLI.',
  [PERMISSIONS.FILESYSTEM_PLUGIN_AUDIO]:
    'Membaca berkas media di folder plugin sendiri (bukan filesystem bebas).',
}

export function isPluginPermission(value: string): value is PluginPermission {
  return (KNOWN_PERMISSIONS as readonly string[]).includes(value)
}

export function describePermission(permission: PluginPermission): string {
  return PERMISSION_DESCRIPTIONS[permission]
}

/**
 * Cek apakah pemilik izin boleh melakukan aksi tertentu.
 * Dipakai bersama oleh host (otorisasi) dan plugin (guard lokal sebelum RPC).
 */
export function can(
  permissions: readonly string[],
  permission: PluginPermission,
): boolean {
  return permissions.includes(permission)
}

/** Izin yang tidak dikenal pada manifest (untuk pesan validasi). */
export function unknownPermissions(
  permissions: readonly string[],
): string[] {
  return permissions.filter((permission) => !isPluginPermission(permission))
}
