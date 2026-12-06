import { icon, type IconName, type IconOptions } from '../icons/index.js'
import {
  normalizeThemeName,
  resolveThemeTokens,
  type ThemeName,
  type ThemeTokens,
} from '../themes/tokens.js'

/**
 * Primitif DOM (vanilla, tanpa React, tanpa store, tanpa router).
 *
 * Dipakai dua konsumen:
 * - plugin yang berjalan di iframe sandbox (`plugins/…/client.ts`),
 * - shell plugin di aplikasi web.
 *
 * Semua gaya memakai token dari `../themes`, jadi tampilan plugin otomatis
 * mengikuti tema terang/gelap aplikasi tanpa CSS eksternal (iframe plugin
 * hanya mengizinkan style inline & `img-src data:`).
 */

export interface CreateUiOptions {
  /** Dokumen tempat elemen dibuat. Default `globalThis.document`. */
  document?: Document
  /** `'light' | 'dark'`; nilai lain dianggap terang. */
  theme?: unknown
}

export interface UiContext {
  document: Document
  theme: ThemeName
  tokens: ThemeTokens
}

export function createUiContext(options: CreateUiOptions = {}): UiContext {
  const doc = options.document ?? globalThis.document
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error(
      'createUiContext membutuhkan Document. Jalankan di browser atau kirim opsi { document }.',
    )
  }
  return {
    document: doc,
    theme: normalizeThemeName(options.theme),
    tokens: resolveThemeTokens(options.theme),
  }
}

function appendAll(
  parent: HTMLElement,
  children: readonly (HTMLElement | null | undefined)[] | undefined,
): void {
  for (const child of children ?? []) {
    if (child) parent.appendChild(child)
  }
}

/** Ikon SVG inline di dalam `<span>` (aman terhadap CSP iframe). */
export function createIcon(
  ctx: UiContext,
  name: IconName,
  options: IconOptions = {},
): HTMLSpanElement {
  const span = ctx.document.createElement('span')
  span.setAttribute('data-dp-ui', 'icon')
  span.setAttribute(
    'style',
    'display:inline-flex;align-items:center;vertical-align:-2px',
  )
  span.innerHTML = icon(name, { color: ctx.tokens.text, ...options })
  return span
}

export type ButtonVariant = 'solid' | 'ghost' | 'subtle' | 'danger'

export interface ButtonOptions {
  label: string
  variant?: ButtonVariant
  icon?: IconName
  title?: string
  disabled?: boolean
  onClick?: () => void
}

export function createButton(
  ctx: UiContext,
  options: ButtonOptions,
): HTMLButtonElement {
  const { tokens } = ctx
  const variant = options.variant ?? 'solid'
  const background =
    variant === 'solid'
      ? tokens.accent
      : variant === 'danger'
        ? tokens.danger
        : tokens.surface
  const color =
    variant === 'solid'
      ? tokens.accentText
      : variant === 'danger'
        ? '#ffffff'
        : tokens.text

  const button = ctx.document.createElement('button')
  button.setAttribute('type', 'button')
  button.setAttribute('data-dp-ui', 'button')
  button.setAttribute('data-variant', variant)
  if (options.title) button.setAttribute('title', options.title)
  if (options.disabled) button.setAttribute('disabled', '')

  button.style.display = 'inline-flex'
  button.style.alignItems = 'center'
  button.style.gap = tokens.spaceXs
  button.style.padding = `${tokens.spaceXs} ${tokens.spaceMd}`
  button.style.borderRadius = tokens.radiusMd
  button.style.fontFamily = tokens.fontFamily
  button.style.fontSize = tokens.fontSizeSm
  button.style.fontWeight = '600'
  button.style.cursor = options.disabled ? 'not-allowed' : 'pointer'
  button.style.opacity = options.disabled ? '0.6' : '1'
  button.style.border = `1px solid ${variant === 'ghost' ? tokens.border : 'transparent'}`
  button.style.background = background
  button.style.color = color

  if (options.icon) {
    button.appendChild(createIcon(ctx, options.icon, { size: 13, color }))
  }
  const label = ctx.document.createElement('span')
  label.textContent = options.label
  button.appendChild(label)

  if (options.onClick) button.addEventListener('click', options.onClick)
  return button
}

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

export interface BadgeOptions {
  label: string
  tone?: BadgeTone
  title?: string
}

export function createBadge(ctx: UiContext, options: BadgeOptions): HTMLSpanElement {
  const { tokens } = ctx
  const tone = options.tone ?? 'neutral'
  const colorByTone: Record<BadgeTone, string> = {
    neutral: tokens.textMuted,
    accent: tokens.accent === '#ffffff' ? tokens.text : tokens.accent,
    success: tokens.success,
    warning: tokens.warning,
    danger: tokens.danger,
  }

  const badge = ctx.document.createElement('span')
  badge.setAttribute('data-dp-ui', 'badge')
  badge.setAttribute('data-tone', tone)
  if (options.title) badge.setAttribute('title', options.title)
  badge.textContent = options.label
  badge.style.display = 'inline-block'
  badge.style.padding = `2px ${tokens.spaceSm}`
  badge.style.borderRadius = tokens.radiusSm
  badge.style.border = `1px solid ${tokens.border}`
  badge.style.background = tokens.surfaceMuted
  badge.style.color = colorByTone[tone]
  badge.style.fontFamily = tokens.fontFamily
  badge.style.fontSize = tokens.fontSizeSm
  badge.style.fontWeight = '600'
  badge.style.lineHeight = '1.6'
  return badge
}

export interface CardOptions {
  title?: string
  subtitle?: string
  /** Baris aksi di kanan judul (tombol/badge). */
  actions?: Array<HTMLElement | null | undefined>
  children?: Array<HTMLElement | null | undefined>
}

export function createCard(ctx: UiContext, options: CardOptions = {}): HTMLDivElement {
  const { tokens } = ctx
  const card = ctx.document.createElement('div')
  card.setAttribute('data-dp-ui', 'card')
  card.style.padding = tokens.spaceMd
  card.style.borderRadius = tokens.radiusLg
  card.style.border = `1px solid ${tokens.border}`
  card.style.background = tokens.surface
  card.style.color = tokens.text
  card.style.fontFamily = tokens.fontFamily
  card.style.fontSize = tokens.fontSizeBase

  if (options.title || options.actions?.length) {
    const header = ctx.document.createElement('div')
    header.setAttribute('data-dp-ui', 'card-header')
    header.style.display = 'flex'
    header.style.justifyContent = 'space-between'
    header.style.alignItems = 'center'
    header.style.gap = tokens.spaceSm
    header.style.marginBottom = tokens.spaceSm

    const titles = ctx.document.createElement('div')
    if (options.title) {
      const title = ctx.document.createElement('strong')
      title.textContent = options.title
      title.style.fontSize = tokens.fontSizeLg
      titles.appendChild(title)
    }
    if (options.subtitle) {
      const subtitle = ctx.document.createElement('div')
      subtitle.textContent = options.subtitle
      subtitle.style.color = tokens.textMuted
      subtitle.style.fontSize = tokens.fontSizeSm
      titles.appendChild(subtitle)
    }
    header.appendChild(titles)
    appendAll(header, options.actions)
    card.appendChild(header)
  }

  appendAll(card, options.children)
  return card
}

export interface TableOptions {
  columns: string[]
  rows: Array<Array<string | number | null | undefined>>
  /** Teks saat tidak ada baris. */
  emptyMessage?: string
}

export function createTable(ctx: UiContext, options: TableOptions): HTMLTableElement {
  const { tokens } = ctx
  const table = ctx.document.createElement('table')
  table.setAttribute('data-dp-ui', 'table')
  table.style.width = '100%'
  table.style.borderCollapse = 'collapse'
  table.style.fontFamily = tokens.fontFamily
  table.style.fontSize = tokens.fontSizeSm

  const thead = ctx.document.createElement('thead')
  const headRow = ctx.document.createElement('tr')
  for (const column of options.columns) {
    const th = ctx.document.createElement('th')
    th.textContent = column
    th.style.textAlign = 'left'
    th.style.padding = `${tokens.spaceXs} ${tokens.spaceSm}`
    th.style.color = tokens.textMuted
    th.style.fontWeight = '600'
    th.style.borderBottom = `1px solid ${tokens.border}`
    headRow.appendChild(th)
  }
  thead.appendChild(headRow)
  table.appendChild(thead)

  const tbody = ctx.document.createElement('tbody')
  if (options.rows.length === 0) {
    const row = ctx.document.createElement('tr')
    const cell = ctx.document.createElement('td')
    cell.colSpan = Math.max(1, options.columns.length)
    cell.textContent = options.emptyMessage ?? 'Tidak ada data.'
    cell.style.padding = tokens.spaceSm
    cell.style.color = tokens.textMuted
    cell.style.textAlign = 'center'
    row.appendChild(cell)
    tbody.appendChild(row)
  } else {
    for (const row of options.rows) {
      const tr = ctx.document.createElement('tr')
      for (const value of row) {
        const td = ctx.document.createElement('td')
        td.textContent = value === null || value === undefined ? '—' : String(value)
        td.style.padding = `${tokens.spaceXs} ${tokens.spaceSm}`
        td.style.borderBottom = `1px solid ${tokens.border}`
        tr.appendChild(td)
      }
      tbody.appendChild(tr)
    }
  }
  table.appendChild(tbody)
  return table
}

export interface CodeBlockOptions {
  code: string
  /** Tinggi maksimum sebelum bisa di-scroll. */
  maxHeight?: string
}

/** Blok kode (mis. DSL mermaid) dengan latar tenggelam dan scroll horizontal. */
export function createCodeBlock(
  ctx: UiContext,
  options: CodeBlockOptions,
): HTMLPreElement {
  const { tokens } = ctx
  const pre = ctx.document.createElement('pre')
  pre.setAttribute('data-dp-ui', 'code-block')
  pre.textContent = options.code
  pre.style.margin = '0'
  pre.style.padding = tokens.spaceSm
  pre.style.borderRadius = tokens.radiusMd
  pre.style.overflowX = 'auto'
  pre.style.maxHeight = options.maxHeight ?? '220px'
  pre.style.background = tokens.surfaceMuted
  pre.style.color = tokens.text
  pre.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace'
  pre.style.fontSize = tokens.fontSizeSm
  pre.style.lineHeight = '1.5'
  return pre
}

export interface TextOptions {
  text: string
  muted?: boolean
  size?: 'sm' | 'base' | 'lg'
}

export function createText(ctx: UiContext, options: TextOptions): HTMLParagraphElement {
  const { tokens } = ctx
  const fontSize =
    options.size === 'sm'
      ? tokens.fontSizeSm
      : options.size === 'lg'
        ? tokens.fontSizeLg
        : tokens.fontSizeBase

  const paragraph = ctx.document.createElement('p')
  paragraph.setAttribute('data-dp-ui', 'text')
  paragraph.textContent = options.text
  paragraph.style.margin = `0 0 ${tokens.spaceSm}`
  paragraph.style.fontFamily = tokens.fontFamily
  paragraph.style.fontSize = fontSize
  paragraph.style.color = options.muted ? tokens.textMuted : tokens.text
  return paragraph
}
