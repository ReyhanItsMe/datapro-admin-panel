import { describe, expect, it } from 'vitest'
import {
  CSS_VARIABLE_BY_TOKEN,
  applyTheme,
  normalizeThemeName,
  resolveThemeTokens,
  themeCssBlock,
  themeCssVariables,
  themeTokens,
} from './tokens.js'

describe('token tema', () => {
  it('menyediakan set lengkap untuk terang & gelap', () => {
    expect(Object.keys(themeTokens)).toEqual(['light', 'dark'])
    expect(themeTokens.light.background).toBe('#ffffff')
    expect(themeTokens.dark.background).toBe('#141414')
    expect(themeTokens.light.radiusMd).toBe(themeTokens.dark.radiusMd)
    expect(Object.keys(CSS_VARIABLE_BY_TOKEN)).toHaveLength(
      Object.keys(themeTokens.light).length,
    )
  })

  it('normalisasi tema tak dikenal menjadi terang', () => {
    expect(normalizeThemeName('dark')).toBe('dark')
    expect(normalizeThemeName('gelap')).toBe('light')
    expect(normalizeThemeName(undefined)).toBe('light')
    expect(normalizeThemeName(42)).toBe('light')
  })

  it('resolveThemeTokens mengikuti normalizeThemeName', () => {
    expect(resolveThemeTokens('dark').text).toBe('#f5f5f5')
    expect(resolveThemeTokens(null).text).toBe('#111111')
  })
})

describe('CSS variable', () => {
  it('menghasilkan deklarasi untuk semua token', () => {
    const css = themeCssVariables('dark')
    expect(css).toContain('--dp-color-bg: #141414;')
    expect(css).toContain('--dp-radius-md: 8px;')
    expect(css.split(';').filter((part) => part.trim()).length).toBe(
      Object.keys(CSS_VARIABLE_BY_TOKEN).length,
    )
  })

  it('themeCssBlock membungkus deklarasi dengan selektor', () => {
    expect(themeCssBlock('light')).toMatch(/^:root \{ .*--dp-color-bg: #ffffff;.* \}$/u)
    expect(themeCssBlock('dark', '.plugin-root')).toMatch(/^\.plugin-root \{/u)
  })

  it('applyTheme menyetel setiap variabel pada elemen akar', () => {
    const properties: Record<string, string> = {}
    const root = {
      style: {
        setProperty(name: string, value: string) {
          properties[name] = value
        },
      },
    }

    applyTheme(root, 'dark')

    expect(properties['--dp-color-bg']).toBe('#141414')
    expect(Object.keys(properties)).toHaveLength(
      Object.keys(CSS_VARIABLE_BY_TOKEN).length,
    )
  })
})
