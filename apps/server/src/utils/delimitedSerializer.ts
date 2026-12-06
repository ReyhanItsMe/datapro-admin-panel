/**
 * Serializer CSV/TSV sesuai RFC 4180.
 *
 * Menggantikan pola `JSON.stringify(value)` pada ekspor CSV yang menghasilkan
 * kutip ganda berlebih, serta memperbaiki ekspor TSV yang sebelumnya tidak
 * meng-escape tab/newline di dalam sel.
 */
export type DelimitedFormat = 'csv' | 'tsv'

export const DELIMITER_BY_FORMAT: Record<DelimitedFormat, string> = {
  csv: ',',
  tsv: '\t',
}

export interface DelimitedSerializerOptions {
  /** Default `,` untuk CSV dan `\t` untuk TSV. */
  delimiter?: string
  /** Akhiran baris. Default `\n` (LF) agar konsisten lintas platform. */
  newline?: string
  /** Sertakan baris header kolom. Default `true`. */
  includeHeader?: boolean
  /** Teks untuk nilai `null`/`undefined`. Default string kosong. */
  nullValue?: string
}

const NEEDS_QUOTING = /[",\r\n\t]/

function normalizeCellValue(
  value: unknown,
  nullValue: string,
): string {
  if (value === null || value === undefined) return nullValue
  if (value instanceof Date) return value.toISOString()
  if (Buffer.isBuffer(value)) return value.toString('base64')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/**
 * Escape satu sel. Nilai dibungkus kutip ganda bila mengandung delimiter,
 * kutip ganda, atau line break — kutip ganda internal digandakan.
 */
export function escapeDelimitedValue(
  value: unknown,
  delimiter = ',',
  nullValue = '',
): string {
  const text = normalizeCellValue(value, nullValue)
  const requiresQuoting =
    NEEDS_QUOTING.test(text) || (delimiter !== '' && text.includes(delimiter))
  if (!requiresQuoting) return text
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * Serialisasi baris objek menjadi teks CSV/TSV.
 * Kolom ditentukan oleh `columns` agar urutan stabil walau sebagian baris
 * tidak memiliki kunci tersebut.
 */
export function serializeDelimited(
  rows: ReadonlyArray<Record<string, unknown>>,
  columns: readonly string[],
  options: DelimitedSerializerOptions = {},
): string {
  const delimiter = options.delimiter ?? ','
  const newline = options.newline ?? '\n'
  const includeHeader = options.includeHeader ?? true
  const nullValue = options.nullValue ?? ''

  if (columns.length === 0 && rows.length === 0) return ''

  const lines: string[] = []
  if (includeHeader && columns.length > 0) {
    lines.push(
      columns
        .map((column) => escapeDelimitedValue(column, delimiter, nullValue))
        .join(delimiter),
    )
  }

  for (const row of rows) {
    lines.push(
      columns
        .map((column) =>
          escapeDelimitedValue(
            row[column] === undefined ? null : row[column],
            delimiter,
            nullValue,
          ),
        )
        .join(delimiter),
    )
  }

  if (lines.length === 0) return ''

  // Baris kosong tetap diwakili `nullValue` per kolom; header-only menghasilkan
  // satu baris berisi nama kolom.
  return lines.join(newline) + newline
}

/** Ambil daftar kolom dari baris pertama (fallback ke daftar kosong). */
export function resolveColumns(
  rows: ReadonlyArray<Record<string, unknown>>,
): string[] {
  return rows.length > 0 ? Object.keys(rows[0] ?? {}) : []
}
