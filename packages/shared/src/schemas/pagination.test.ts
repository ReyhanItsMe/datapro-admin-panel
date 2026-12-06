import { describe, expect, it } from 'vitest'
import { DEFAULT_PAGE_SIZE } from '../constants/pagination.js'
import { paginationQuerySchema } from './pagination.js'

describe('paginationQuerySchema', () => {
  it('memberi default halaman & ukuran halaman', () => {
    const parsed = paginationQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(DEFAULT_PAGE_SIZE)
  })

  it('mengubah query string menjadi angka', () => {
    const parsed = paginationQuerySchema.parse({ page: '3', pageSize: '25' })
    expect(parsed).toEqual({ page: 3, pageSize: 25 })
  })

  it('menolak halaman < 1 dan ukuran halaman di luar batas', () => {
    expect(paginationQuerySchema.safeParse({ page: '0' }).success).toBe(false)
    expect(paginationQuerySchema.safeParse({ pageSize: '0' }).success).toBe(false)
    expect(paginationQuerySchema.safeParse({ pageSize: '9999' }).success).toBe(false)
  })
})
