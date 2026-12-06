import type { DatabaseEngineId } from '../../types/api'

interface EngineIconProps {
  engine: DatabaseEngineId | string
  /** Ukuran sisi ikon dalam piksel (default 16). */
  size?: number
  className?: string
}

interface EngineGlyph {
  label: string
  /** Warna aksen merek engine (dipakai saat ikon ditampilkan tunggal). */
  accent: string
  paths: string[]
}

const ENGINE_GLYPHS: Record<string, EngineGlyph> = {
  mariadb: {
    label: 'MariaDB',
    accent: '#0A7EA4',
    paths: [
      'M4 5.5c0-1 1.8-1.8 4-1.8s4 .8 4 1.8-1.8 1.8-4 1.8-4-.8-4-1.8Z',
      'M4 5.5v4c0 1 1.8 1.8 4 1.8s4-.8 4-1.8v-4',
      'M4 9.5v4c0 1 1.8 1.8 4 1.8s4-.8 4-1.8v-4',
    ],
  },
  mysql: {
    label: 'MySQL',
    accent: '#00758F',
    paths: [
      'M8 2.5c2.4 1.2 3.8 3.2 3.8 5.4S10.4 11.6 8 12.8c-2.4-1.2-3.8-2.7-3.8-4.9S5.6 3.7 8 2.5Z',
      'M8 5v5',
      'M5.8 7.6 8 9.4l2.2-1.8',
    ],
  },
  postgresql: {
    label: 'PostgreSQL',
    accent: '#336791',
    paths: [
      'M3.5 5.8c0-1.8 2-3.3 4.5-3.3s4.5 1.5 4.5 3.3',
      'M3.5 5.8v4.4c0 1.8 2 3.3 4.5 3.3s4.5-1.5 4.5-3.3V5.8',
      'M6 6.2v4.2',
      'M10.2 8.2h.01',
    ],
  },
  sqlite: {
    label: 'SQLite',
    accent: '#0F80CC',
    paths: [
      'M3.8 3.4h8.4v6.2H3.8z',
      'M8 9.6v3.6',
      'M5.8 13.2h4.4',
      'M5.6 5.4h2.4',
      'M5.6 7.4h4.8',
    ],
  },
  mongodb: {
    label: 'MongoDB',
    accent: '#116149',
    paths: [
      'M8 2.2c2 1.8 3 3.6 3 5.4s-1 3.4-3 4.6c-2-1.2-3-2.8-3-4.6S6 4 8 2.2Z',
      'M8 2.6v10.6',
      'M6.8 12.4h2.4',
    ],
  },
  redis: {
    label: 'Redis',
    accent: '#A41E11',
    paths: [
      'M3.4 5.6 8 3.6l4.6 2L8 7.6l-4.6-2Z',
      'M3.4 8.4 8 10.4l4.6-2',
      'M3.4 11.2 8 13.2l4.6-2',
    ],
  },
}

const FALLBACK_GLYPH: EngineGlyph = {
  label: 'Database',
  accent: '#525252',
  paths: [
    'M3.5 5.8c0-1.8 2-3.3 4.5-3.3s4.5 1.5 4.5 3.3',
    'M3.5 5.8v4.4c0 1.8 2 3.3 4.5 3.3s4.5-1.5 4.5-3.3V5.8',
  ],
}

/**
 * Ikon engine database (inline SVG, tanpa request jaringan).
 *
 * Disiapkan sebagai primitif bersama — belum dipakai halaman mana pun.
 * Berkas aset yang sama juga tersedia di `apps/web/public/icons/*.svg`
 * untuk kebutuhan dokumentasi atau `<img src>`.
 */
export function EngineIcon({ engine, size = 16, className = '' }: EngineIconProps) {
  const glyph = ENGINE_GLYPHS[engine] ?? FALLBACK_GLYPH

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      role="img"
      aria-label={glyph.label}
      className={className}
      fill="none"
      stroke={glyph.accent}
      strokeWidth={1.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <title>{glyph.label}</title>
      {glyph.paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
}
