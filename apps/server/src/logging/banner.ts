/**
 * Banner startup ringkas — dicetak sekali saat server siap.
 *
 * Isinya hanya yang dicari orang saat pertama kali menyalakan panel: alamat,
 * cara login, di mana datanya, dan bagaimana mengubah tingkat detail log.
 */

export interface BannerInfo {
  version: string
  url: string
  username: string
  /** `true` bila login memakai password. */
  passwordEnabled: boolean
  storageDir: string
  /** `null` bila UI belum dibangun (server hanya API). */
  webUiDir: string | null
  /** Folder konfigurasi (`datapro.config.json`). */
  configPath?: string
  /** Mode log aktif, mis. `pretty`. */
  logFormat?: string
  /** Level log aktif, mis. `info`. */
  logLevel?: string
  color?: boolean
}

const RESET = '\u001b[0m'
const DIM = '\u001b[2m'
const BOLD = '\u001b[1m'
const TEAL = '\u001b[36m'

export function formatBanner(info: BannerInfo): string {
  const color = info.color ?? false
  const paint = (code: string) => (text: string) => (color ? `${code}${text}${RESET}` : text)
  const label = (text: string) => paint(DIM)(text.padEnd(9))

  const rows: Array<[string, string]> = [
    ['URL', info.url],
    ['Login', info.passwordEnabled ? `${info.username} (dengan password)` : `${info.username} (tanpa password)`],
    ['Data', info.storageDir],
  ]
  if (info.webUiDir) rows.push(['UI', info.webUiDir])
  if (info.configPath) rows.push(['Config', info.configPath])
  if (info.logFormat) {
    const level = info.logLevel ? ` · LOG_LEVEL=${info.logLevel}` : ''
    rows.push(['Log', `${info.logFormat}${level}`])
  }

  const width = Math.max(...rows.map(([key]) => key.length))
  const lines = rows.map(([key, value]) => `  ${label(key.padEnd(width))} ${value}`)

  const title = `${paint(BOLD)(info.version ? `DataPro Admin Panel v${info.version}` : 'DataPro Admin Panel')}`
  const rule = paint(DIM)('─'.repeat(Math.min(64, 16 + Math.max(...rows.map(([, v]) => v.length)))))

  return [``, `  ${paint(TEAL)('▌')} ${title}`, `  ${rule}`, ...lines, ``, ``].join('\n')
}

/**
 * URL yang ditampilkan di banner.
 *
 * Saat server terbuka ke jaringan (`0.0.0.0`), `localhost` menyesatkan: pengguna
 * justru ingin alamat IP yang bisa dibuka dari HP. Bila IP lokal tidak diketahui,
 * kembali ke `localhost`.
 */
export function resolveDisplayUrl(host: string, port: number | string, lanAddress?: string | null): string {
  const wildcard = host === '0.0.0.0' || host === '::' || host === ''
  if (wildcard) return `http://${lanAddress && lanAddress.length > 0 ? lanAddress : 'localhost'}:${port}`
  return `http://${host}:${port}`
}
