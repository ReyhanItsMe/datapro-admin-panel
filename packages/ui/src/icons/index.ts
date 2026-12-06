/**
 * Ikon SVG inline sebagai string.
 *
 * Alasan memakai string (bukan komponen React): ikon dipakai di iframe plugin
 * yang tidak memuat React, dan CSP iframe hanya mengizinkan `img-src data:`.
 * SVG inline tidak butuh jaringan sama sekali.
 */

export type IconName =
  | 'refresh'
  | 'database'
  | 'check'
  | 'warning'
  | 'close'
  | 'chart'

export interface IconOptions {
  size?: number
  /** `currentColor` mengikuti warna teks induk. */
  color?: string
  /** Label aksesibilitas; tanpa ini ikon dianggap dekoratif. */
  title?: string
}

const PATHS: Record<IconName, string> = {
  refresh:
    'M21 12a9 9 0 1 1-3-6.7M21 3v6h-6',
  database:
    'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3Zm8 3v12c0 1.7-3.6 3-8 3s-8-1.3-8-3V6m16 6c0 1.7-3.6 3-8 3s-8-1.3-8-3',
  check: 'M20 6 9 17l-5-5',
  warning:
    'M12 3 2.5 20h19L12 3Zm0 6v5m0 3.5v.5',
  close: 'M6 6l12 12M18 6 6 18',
  chart: 'M4 20V10m5 10V4m5 16v-7m5 7V8',
}

/** Escape minimal untuk atribut SVG. */
function escapeAttribute(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
}

export function icon(name: IconName, options: IconOptions = {}): string {
  const size = options.size && options.size > 0 ? Math.round(options.size) : 16
  const color = options.color ?? 'currentColor'
  const title = options.title
  const label = title
    ? `<title>${escapeAttribute(title)}</title>`
    : ''

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"`,
    ` stroke="${escapeAttribute(color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`,
    ` role="${title ? 'img' : 'presentation'}"${title ? '' : ' aria-hidden="true"'}>`,
    label,
    `<path d="${PATHS[name]}"/>`,
    '</svg>',
  ].join('')
}

export function iconNames(): IconName[] {
  return Object.keys(PATHS) as IconName[]
}
