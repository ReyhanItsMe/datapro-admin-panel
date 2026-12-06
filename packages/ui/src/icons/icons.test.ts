import { describe, expect, it } from 'vitest'
import { icon, iconNames } from './index.js'

describe('icon', () => {
  it('mengembalikan SVG inline dengan ukuran default 16', () => {
    const svg = icon('refresh')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('width="16"')
    expect(svg).toContain('viewBox="0 0 24 24"')
    expect(svg).toContain('stroke="currentColor"')
    expect(svg).toContain('aria-hidden="true"')
    expect(svg.endsWith('</svg>')).toBe(true)
  })

  it('menghormati ukuran & warna kustom', () => {
    const svg = icon('database', { size: 24, color: '#111111' })
    expect(svg).toContain('width="24"')
    expect(svg).toContain('stroke="#111111"')
  })

  it('mengabaikan ukuran tidak valid', () => {
    expect(icon('check', { size: 0 })).toContain('width="16"')
    expect(icon('check', { size: -4 })).toContain('width="16"')
  })

  it('menambahkan title + role img dan meng-escape isinya', () => {
    const svg = icon('warning', { title: 'Awas <script>' })
    expect(svg).toContain('<title>Awas &lt;script&gt;</title>')
    expect(svg).toContain('role="img"')
    expect(svg).not.toContain('aria-hidden')
    expect(svg).not.toContain('<script>')
  })

  it('enam ikon tersedia', () => {
    expect(iconNames()).toEqual([
      'refresh',
      'database',
      'check',
      'warning',
      'close',
      'chart',
    ])
  })
})
