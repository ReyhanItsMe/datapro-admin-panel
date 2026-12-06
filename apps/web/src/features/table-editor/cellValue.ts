import type { TableCellValue, TableColumnEntryDto } from '../../types/api'

const NUMERIC_TYPE = /(int|decimal|numeric|real|double|float|serial)/i

/**
 * Konversi input form (string) menjadi nilai sel sesuai tipe kolom.
 * String kosong menjadi `null` kecuali kolom `NOT NULL`.
 */
export function coerceCellValue(
  raw: string,
  column: TableColumnEntryDto | undefined,
): TableCellValue {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return column?.nullable === false ? '' : null
  if (column && NUMERIC_TYPE.test(column.dataType)) {
    const numeric = Number(trimmed)
    if (!Number.isNaN(numeric)) return numeric
  }
  if (column && /bool/i.test(column.dataType)) {
    if (trimmed.toLowerCase() === 'true') return true
    if (trimmed.toLowerCase() === 'false') return false
  }
  return raw
}

/** Representasi teks sebuah nilai sel untuk ditampilkan di grid. */
export function displayCellValue(value: TableCellValue): string {
  if (value === null) return 'NULL'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}
