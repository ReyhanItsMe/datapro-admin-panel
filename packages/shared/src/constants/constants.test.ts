import { describe, expect, it } from 'vitest'
import {
  ENGINE_DEFAULT_PORTS,
  ENGINE_IDS,
  engineLabel,
  isNoSqlEngine,
  isSqlEngine,
} from './engines.js'
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  clampPage,
  clampPageSize,
  pageOffset,
} from './pagination.js'

describe('konstanta engine', () => {
  it('memuat enam engine dengan label & port default', () => {
    expect(ENGINE_IDS).toHaveLength(6)
    expect(engineLabel('mariadb')).toBe('MariaDB')
    expect(engineLabel('tidak-dikenal')).toBe('tidak-dikenal')
    expect(ENGINE_DEFAULT_PORTS.mariadb).toBe(3306)
    expect(ENGINE_DEFAULT_PORTS.sqlite).toBe(0)
  })

  it('memisahkan engine SQL dan NoSQL', () => {
    expect(isSqlEngine('postgresql')).toBe(true)
    expect(isSqlEngine('mariadb')).toBe(true)
    expect(isSqlEngine('mongodb')).toBe(false)
    expect(isNoSqlEngine('redis')).toBe(true)
    expect(isNoSqlEngine('sqlite')).toBe(false)
  })
})

describe('paginasi', () => {
  it('memakai default untuk nilai kosong/tidak valid', () => {
    expect(clampPageSize(undefined)).toBe(DEFAULT_PAGE_SIZE)
    expect(clampPageSize(Number.NaN)).toBe(DEFAULT_PAGE_SIZE)
    expect(clampPageSize(0)).toBe(DEFAULT_PAGE_SIZE)
    expect(clampPageSize(-10)).toBe(DEFAULT_PAGE_SIZE)
  })

  it('membatasi ukuran halaman ke batas atas', () => {
    expect(clampPageSize(9999)).toBe(MAX_PAGE_SIZE)
    expect(clampPageSize(25)).toBe(25)
  })

  it('menjaga nomor halaman minimal 1 dan menghitung offset', () => {
    expect(clampPage(0)).toBe(1)
    expect(clampPage(undefined)).toBe(1)
    expect(clampPage(3)).toBe(3)
    expect(pageOffset(1, 50)).toBe(0)
    expect(pageOffset(3, 50)).toBe(100)
  })
})
