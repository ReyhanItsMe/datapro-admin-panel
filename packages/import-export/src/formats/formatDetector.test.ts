import { describe, expect, it } from 'vitest'
import {
  detectFormatFromContent,
  detectFormatFromFilename,
  detectImportFormat,
} from './formatDetector.js'

describe('detectFormatFromFilename', () => {
  it('mengenali ekstensi umum (case-insensitive)', () => {
    expect(detectFormatFromFilename('data.CSV')).toBe('csv')
    expect(detectFormatFromFilename('data.tsv')).toBe('tsv')
    expect(detectFormatFromFilename('dump.sql')).toBe('sql')
    expect(detectFormatFromFilename('sheet.xlsx')).toBe('xlsx')
    expect(detectFormatFromFilename('events.jsonl')).toBe('ndjson')
    expect(detectFormatFromFilename('data.json')).toBe('json')
    expect(detectFormatFromFilename('berkas.txt')).toBe('unknown')
    expect(detectFormatFromFilename('tanpa-ekstensi')).toBe('unknown')
  })
})

describe('detectFormatFromContent', () => {
  it('membedakan JSON dokumen tunggal dan NDJSON', () => {
    expect(detectFormatFromContent('[{"id":1}]')).toBe('json')
    expect(detectFormatFromContent('{"id":1}\n{"id":2}')).toBe('ndjson')
  })

  it('mengenali dump SQL', () => {
    expect(detectFormatFromContent('INSERT INTO users VALUES (1);')).toBe('sql')
    expect(detectFormatFromContent('CREATE TABLE users (id int);')).toBe('sql')
  })

  it('membedakan TSV dan CSV dari baris pertama', () => {
    expect(detectFormatFromContent('id\tname')).toBe('tsv')
    expect(detectFormatFromContent('id,name')).toBe('csv')
    expect(detectFormatFromContent('satu-kolom-saja')).toBe('unknown')
  })

  it('mengembalikan unknown untuk teks kosong', () => {
    expect(detectFormatFromContent('   ')).toBe('unknown')
  })
})

describe('detectImportFormat', () => {
  it('memprioritaskan ekstensi berkas', () => {
    expect(detectImportFormat('data.csv', 'id\tname')).toBe('csv')
  })

  it('memakai isi bila ekstensi tidak dikenal', () => {
    expect(detectImportFormat('data.bin', 'id,paket')).toBe('csv')
    expect(detectImportFormat('data.bin', '[{"id":1}]')).toBe('json')
  })
})
