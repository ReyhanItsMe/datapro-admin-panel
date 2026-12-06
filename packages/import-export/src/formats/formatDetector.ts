/**
 * Deteksi format file impor dari nama berkas dan/atau cuplikan isinya.
 * Dipakai UI (menentukan mode preview) dan server (memilih parser).
 */
export type ImportFormat = 'csv' | 'tsv' | 'json' | 'ndjson' | 'sql' | 'xlsx' | 'unknown'

const EXTENSION_FORMATS: Record<string, ImportFormat> = {
  csv: 'csv',
  tsv: 'tsv',
  tab: 'tsv',
  json: 'json',
  jsonl: 'ndjson',
  ndjson: 'ndjson',
  sql: 'sql',
  xlsx: 'xlsx',
  xls: 'xlsx',
}

/** Deteksi dari ekstensi berkas (prioritas utama). */
export function detectFormatFromFilename(filename: string): ImportFormat {
  const extension = filename.trim().toLowerCase().split('.').pop() ?? ''
  return EXTENSION_FORMATS[extension] ?? 'unknown'
}

/**
 * Deteksi dari cuplikan isi bila ekstensi tidak dikenal:
 * `{`/`[` → JSON (atau NDJSON kalau banyak baris objek), `INSERT`/`CREATE` → SQL,
 * tab pada baris pertama → TSV, selain itu CSV.
 */
export function detectFormatFromContent(sample: string): ImportFormat {
  const text = (sample ?? '').replace(/^\uFEFF/u, '').trim()
  if (text === '') return 'unknown'

  if (text.startsWith('{') || text.startsWith('[')) {
    const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '')
    const manyObjects =
      lines.length > 1 && lines.every((line) => line.trim().startsWith('{'))
    if (manyObjects) return 'ndjson'
    return 'json'
  }

  const upper = text.slice(0, 512).toUpperCase()
  if (upper.includes('INSERT INTO') || upper.includes('CREATE TABLE')) return 'sql'

  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  if (firstLine.includes('\t')) return 'tsv'
  if (firstLine.includes(',')) return 'csv'

  return 'unknown'
}

/** Gabungan: ekstensi dulu, lalu isi bila masih tidak dikenal. */
export function detectImportFormat(filename: string, sample = ''): ImportFormat {
  const byName = detectFormatFromFilename(filename)
  if (byName !== 'unknown') return byName
  return detectFormatFromContent(sample)
}
