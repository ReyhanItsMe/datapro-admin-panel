/**
 * Parser CSV/TSV sesuai RFC 4180.
 *
 * Versi sebelumnya hidup di dalam route (`apps/server/src/routes/importExport.ts`)
 * dan bekerja per baris: `text.split(/\r?\n/)` lalu pecah per delimiter. Pola itu
 * **merusak sel yang berisi newline di dalam kutip** (CSV legal, mis. catatan
 * multi-baris hasil ekspor Excel). Parser ini memindai seluruh teks karakter per
 * karakter sehingga kutip, newline di dalam kutip, CRLF, dan BOM semuanya aman.
 */

export interface DelimitedParseOptions {
  /** Default `,`. Gunakan `\t` untuk TSV. */
  delimiter?: string
  /** Buang baris kosong dan baris komentar (`#…`). Default `true`. */
  skipBlankAndComments?: boolean
  /** Trim spasi di awal/akhir tiap sel. Default `true`. */
  trimValues?: boolean
  /** Anggap baris pertama sebagai header. Default `true`. */
  hasHeader?: boolean
}

export interface DelimitedParseResult {
  /** Nama kolom (dari header, atau `column_1…column_n` bila tanpa header). */
  headers: string[]
  rows: Array<Record<string, string>>
  /** Baris yang jumlah selnya tidak sama dengan jumlah header. */
  mismatchedRows: number
}

/** Buang BOM (U+FEFF) di awal teks — umum pada ekspor Excel. */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Pecah teks menjadi baris-baris sel, menghormati kutip dan newline di dalamnya. */
function splitRecords(
  text: string,
  delimiter: string,
): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let cell = ''
  let inQuotes = false
  let cellWasQuoted = false

  const endCell = () => {
    record.push(cellWasQuoted ? cell : cell)
    cell = ''
    cellWasQuoted = false
  }
  const endRecord = () => {
    endCell()
    records.push(record)
    record = []
  }

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }

    if (char === '"' && cell === '') {
      inQuotes = true
      cellWasQuoted = true
      continue
    }
    if (char === delimiter) {
      endCell()
      continue
    }
    if (char === '\r') {
      // CRLF maupun CR tunggal dianggap akhir record.
      if (text[i + 1] === '\n') i += 1
      endRecord()
      continue
    }
    if (char === '\n') {
      endRecord()
      continue
    }
    cell += char
  }

  // Sisa teks tanpa newline penutup.
  if (cell !== '' || record.length > 0) endRecord()
  return records
}

export function parseDelimited(
  raw: string,
  options: DelimitedParseOptions = {},
): DelimitedParseResult {
  const delimiter = options.delimiter ?? ','
  const skipBlankAndComments = options.skipBlankAndComments ?? true
  const trimValues = options.trimValues ?? true
  const hasHeader = options.hasHeader ?? true

  if (delimiter.length !== 1) {
    throw new Error('Delimiter harus satu karakter (mis. "," atau "\\t").')
  }

  const text = stripBom(raw ?? '')
  const records = splitRecords(text, delimiter)
    .map((record) =>
      trimValues ? record.map((cell) => cell.trim()) : record,
    )
    .filter((record) => {
      if (!skipBlankAndComments) return true
      if (record.length === 1 && record[0] === '') return false
      return !(record.length > 0 && record[0].startsWith('#'))
    })

  if (records.length === 0) return { headers: [], rows: [], mismatchedRows: 0 }

  const headerRecord = records[0] ?? []
  const headers = hasHeader
    ? headerRecord.map((header, index) =>
        header === '' ? `column_${index + 1}` : header,
      )
    : headerRecord.map((_cell, index) => `column_${index + 1}`)

  const dataRecords = hasHeader ? records.slice(1) : records
  let mismatchedRows = 0
  const rows: Array<Record<string, string>> = []

  for (const record of dataRecords) {
    if (record.length !== headers.length) mismatchedRows += 1
    const row: Record<string, string> = {}
    headers.forEach((header, index) => {
      row[header] = record[index] ?? ''
    })
    rows.push(row)
  }

  return { headers, rows, mismatchedRows }
}

/** Varian ringkas: langsung mengembalikan baris objek (tanpa metadata). */
export function parseDelimitedRows(
  raw: string,
  options: DelimitedParseOptions = {},
): Array<Record<string, string>> {
  return parseDelimited(raw, options).rows
}
