import { describe, expect, it, vi } from 'vitest'
import {
  createBadge,
  createButton,
  createCard,
  createCodeBlock,
  createIcon,
  createTable,
  createText,
  createUiContext,
} from './index.js'

/**
 * Stub DOM minimal (tanpa jsdom). Stub hanya mengenal API yang boleh dipakai
 * primitives — kalau sebuah primitive memakai API DOM lain, test akan gagal
 * dan itu memang tujuannya.
 */
class FakeStyle {
  private readonly properties: Record<string, string> = {}
  setProperty(name: string, value: string): void {
    this.properties[name] = value
  }
  get(name: string): string | undefined {
    return this.properties[name]
  }
  [key: string]: unknown
}

class FakeElement {
  readonly tagName: string
  readonly style = new FakeStyle()
  readonly children: FakeElement[] = []
  readonly attributes: Record<string, string> = {}
  readonly listeners: Record<string, Array<() => void>> = {}
  textContent = ''
  innerHTML = ''
  colSpan = 1

  constructor(tagName: string) {
    this.tagName = tagName
  }

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child)
    return child
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  addEventListener(type: string, listener: () => void): void {
    this.listeners[type] = [...(this.listeners[type] ?? []), listener]
  }

  click(): void {
    for (const listener of this.listeners.click ?? []) listener()
  }
}

function makeContext(theme: 'light' | 'dark' = 'light') {
  const document = {
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
  return createUiContext({ document, theme })
}

describe('createUiContext', () => {
  it('melempar galat bila dokumen tidak tersedia', () => {
    expect(() => createUiContext({ document: {} as Document })).toThrow(
      /membutuhkan Document/u,
    )
  })

  it('menyimpan tema dan token', () => {
    const ctx = makeContext('dark')
    expect(ctx.theme).toBe('dark')
    expect(ctx.tokens.background).toBe('#141414')
  })
})

describe('createButton', () => {
  it('memakai gaya solid secara default', () => {
    const ctx = makeContext()
    const button = createButton(ctx, { label: 'Muat ulang' })

    expect(button.attributes['data-dp-ui']).toBe('button')
    expect(button.attributes['data-variant']).toBe('solid')
    expect(button.style.background).toBe('#111111')
    expect(button.style.color).toBe('#ffffff')
    expect(button.children).toHaveLength(1)
    expect(button.children[0]?.textContent).toBe('Muat ulang')
  })

  it('mendukung varian ghost, ikon, disabled, dan onClick', () => {
    const ctx = makeContext('dark')
    const onClick = vi.fn()
    const button = createButton(ctx, {
      label: 'Refresh',
      variant: 'ghost',
      icon: 'refresh',
      disabled: true,
      onClick,
    })

    expect(button.style.border).toContain('#2a2a2a')
    expect(button.style.background).toBe('#1b1b1b')
    expect(button.attributes.disabled).toBe('')
    expect(button.style.cursor).toBe('not-allowed')
    expect(button.children[0]?.attributes['data-dp-ui']).toBe('icon')

    button.attributes.disabled = ''
    button.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('createBadge', () => {
  it('mewarnai sesuai tone', () => {
    const ctx = makeContext()
    expect(createBadge(ctx, { label: 'aktif', tone: 'success' }).style.color).toBe(
      '#15803d',
    )
    expect(createBadge(ctx, { label: 'gagal', tone: 'danger' }).style.color).toBe(
      '#dc2626',
    )
    expect(createBadge(ctx, { label: 'netral' }).style.color).toBe('#6b7280')
  })

  it('menyimpan label & atribut tambahan', () => {
    const badge = createBadge(makeContext(), {
      label: '1.1.0',
      tone: 'accent',
      title: 'versi plugin',
    })
    expect(badge.textContent).toBe('1.1.0')
    expect(badge.attributes.title).toBe('versi plugin')
    expect(badge.attributes['data-tone']).toBe('accent')
  })
})

describe('createCard', () => {
  it('menyusun header dengan judul, subjudul, dan aksi', () => {
    const ctx = makeContext()
    const action = createButton(ctx, { label: 'Detail' })
    const body = createText(ctx, { text: 'Isi kartu' })

    const card = createCard(ctx, {
      title: 'Ringkasan',
      subtitle: '3 koneksi',
      actions: [action, null],
      children: [body],
    })

    const header = card.children[0]
    expect(header?.attributes['data-dp-ui']).toBe('card-header')
    const [titles, actions] = header?.children ?? []
    expect(titles?.children.map((child) => child.textContent)).toEqual([
      'Ringkasan',
      '3 koneksi',
    ])
    expect(actions?.children).toHaveLength(1)
    expect(card.children[1]?.textContent).toBe('Isi kartu')
  })

  it('tanpa judul & aksi tidak membuat header', () => {
    const card = createCard(makeContext(), {
      children: [createText(makeContext(), { text: 'x' })],
    })
    expect(card.children).toHaveLength(1)
    expect(card.children[0]?.attributes['data-dp-ui']).toBe('text')
  })
})

describe('createTable', () => {
  it('membuat header dan baris data', () => {
    const ctx = makeContext()
    const table = createTable(ctx, {
      columns: ['Nama', 'Engine'],
      rows: [
        ['Demo', 'sqlite'],
        ['Produksi', null],
      ],
    })

    const [thead, tbody] = table.children
    expect(thead?.children[0]?.children.map((cell) => cell.textContent)).toEqual([
      'Nama',
      'Engine',
    ])
    expect(tbody?.children).toHaveLength(2)
    expect(tbody?.children[1]?.children.map((cell) => cell.textContent)).toEqual([
      'Produksi',
      '—',
    ])
  })

  it('menampilkan empty state saat tidak ada baris', () => {
    const table = createTable(makeContext(), {
      columns: ['A', 'B'],
      rows: [],
      emptyMessage: 'Belum ada data.',
    })
    const cell = table.children[1]?.children[0]?.children[0]
    expect(cell?.textContent).toBe('Belum ada data.')
    expect(cell?.colSpan).toBe(2)
  })
})

describe('createCodeBlock', () => {
  it('merender teks apa adanya dengan latar tenggelam', () => {
    const ctx = makeContext('dark')
    const pre = createCodeBlock(ctx, { code: 'erDiagram\n  users {}' })
    expect(pre.tagName).toBe('pre')
    expect(pre.textContent).toBe('erDiagram\n  users {}')
    expect(pre.style.background).toBe('#202020')
    expect(pre.style.maxHeight).toBe('220px')
    expect(createCodeBlock(ctx, { code: 'x', maxHeight: '80px' }).style.maxHeight).toBe(
      '80px',
    )
  })
})

describe('createText & createIcon', () => {
  it('createText menghormati varian muted & ukuran', () => {
    const ctx = makeContext()
    const muted = createText(ctx, { text: 'catatan', muted: true, size: 'sm' })
    expect(muted.style.color).toBe('#6b7280')
    expect(muted.style.fontSize).toBe('11px')
    expect(createText(ctx, { text: 'judul', size: 'lg' }).style.fontSize).toBe(
      '13px',
    )
  })

  it('createIcon menempelkan SVG inline ke span', () => {
    const span = createIcon(makeContext(), 'chart', { size: 20 })
    expect(span.attributes['data-dp-ui']).toBe('icon')
    expect(span.innerHTML).toContain('<svg')
    expect(span.innerHTML).toContain('width="20"')
  })
})
