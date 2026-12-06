/**
 * Token desain bersama untuk aplikasi web **dan** plugin yang berjalan di
 * iframe sandbox.
 *
 * Sengaja tanpa dependensi CSS framework: token dipakai dua cara —
 * (1) `themeCssVariables()` menyuntik CSS custom properties ke akar dokumen,
 * (2) primitives membacanya langsung sebagai nilai inline style.
 */

export type ThemeName = 'light' | 'dark'

export interface ThemeTokens {
  /** Latar dokumen. */
  background: string
  /** Latar kartu/panel. */
  surface: string
  /** Latar elemen yang sedikit tenggelam (header tabel, dsb). */
  surfaceMuted: string
  border: string
  borderStrong: string
  text: string
  textMuted: string
  /** Warna aksi utama (tombol solid). */
  accent: string
  accentText: string
  danger: string
  warning: string
  success: string
  /** Radius sudut. */
  radiusSm: string
  radiusMd: string
  radiusLg: string
  /** Jarak dasar. */
  spaceXs: string
  spaceSm: string
  spaceMd: string
  spaceLg: string
  fontFamily: string
  fontSizeSm: string
  fontSizeBase: string
  fontSizeLg: string
}

const SHARED = {
  radiusSm: '6px',
  radiusMd: '8px',
  radiusLg: '12px',
  spaceXs: '4px',
  spaceSm: '8px',
  spaceMd: '12px',
  spaceLg: '16px',
  fontFamily:
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontSizeSm: '11px',
  fontSizeBase: '12px',
  fontSizeLg: '13px',
} satisfies Partial<ThemeTokens>

export const themeTokens: Record<ThemeName, ThemeTokens> = {
  light: {
    ...SHARED,
    background: '#ffffff',
    surface: '#ffffff',
    surfaceMuted: '#f5f5f5',
    border: '#e5e5e5',
    borderStrong: '#d4d4d4',
    text: '#111111',
    textMuted: '#6b7280',
    accent: '#111111',
    accentText: '#ffffff',
    danger: '#dc2626',
    warning: '#d97706',
    success: '#15803d',
  },
  dark: {
    ...SHARED,
    background: '#141414',
    surface: '#1b1b1b',
    surfaceMuted: '#202020',
    border: '#2a2a2a',
    borderStrong: '#3a3a3a',
    text: '#f5f5f5',
    textMuted: '#a1a1aa',
    accent: '#ffffff',
    accentText: '#111111',
    danger: '#f87171',
    warning: '#fbbf24',
    success: '#4ade80',
  },
}

/** Normalisasi tema dari sumber tak tepercaya (`'dark'` | lainnya → light). */
export function normalizeThemeName(theme: unknown): ThemeName {
  return theme === 'dark' ? 'dark' : 'light'
}

export function resolveThemeTokens(theme: unknown): ThemeTokens {
  return themeTokens[normalizeThemeName(theme)]
}

/** Peta token → nama CSS custom property (`--dp-color-bg`, …). */
export const CSS_VARIABLE_BY_TOKEN: Record<keyof ThemeTokens, string> = {
  background: '--dp-color-bg',
  surface: '--dp-color-surface',
  surfaceMuted: '--dp-color-surface-muted',
  border: '--dp-color-border',
  borderStrong: '--dp-color-border-strong',
  text: '--dp-color-text',
  textMuted: '--dp-color-text-muted',
  accent: '--dp-color-accent',
  accentText: '--dp-color-accent-text',
  danger: '--dp-color-danger',
  warning: '--dp-color-warning',
  success: '--dp-color-success',
  radiusSm: '--dp-radius-sm',
  radiusMd: '--dp-radius-md',
  radiusLg: '--dp-radius-lg',
  spaceXs: '--dp-space-xs',
  spaceSm: '--dp-space-sm',
  spaceMd: '--dp-space-md',
  spaceLg: '--dp-space-lg',
  fontFamily: '--dp-font-family',
  fontSizeSm: '--dp-font-size-sm',
  fontSizeBase: '--dp-font-size-base',
  fontSizeLg: '--dp-font-size-lg',
}

/** Deklarasi CSS custom properties untuk satu tema (tanpa selektor). */
export function themeCssVariables(theme: unknown): string {
  const tokens = resolveThemeTokens(theme)
  return (Object.keys(CSS_VARIABLE_BY_TOKEN) as Array<keyof ThemeTokens>)
    .map((key) => `${CSS_VARIABLE_BY_TOKEN[key]}: ${tokens[key]};`)
    .join(' ')
}

/** Blok CSS lengkap: `themeCssBlock('dark', ':root')`. */
export function themeCssBlock(theme: unknown, selector = ':root'): string {
  return `${selector} { ${themeCssVariables(theme)} }`
}

/** Terapkan token sebagai CSS custom properties ke sebuah elemen akar. */
export function applyTheme(
  root: { style: { setProperty(name: string, value: string): void } },
  theme: unknown,
): void {
  const tokens = resolveThemeTokens(theme)
  for (const key of Object.keys(CSS_VARIABLE_BY_TOKEN) as Array<keyof ThemeTokens>) {
    root.style.setProperty(CSS_VARIABLE_BY_TOKEN[key], tokens[key])
  }
}
