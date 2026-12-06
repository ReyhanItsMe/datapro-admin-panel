/**
 * Parser JSON untuk impor data.
 *
 * Menerima tiga bentuk yang lazim dipakai hasil ekspor database:
 * 1. array of object — `[{ "id": 1 }, …]`,
 * 2. objek dengan nama tabel sebagai kunci — `{ "users": [ … ] }`,
 * 3. JSON Lines / NDJSON — satu objek per baris.
 */
export interface JsonParseOptions {
  /** Nama tabel/kunci yang diprioritaskan bila JSON berupa objek pembungkus. */
  tableName?: string
}

export interface JsonParseResult {
  rows: Array<Record<string, unknown>>
  /** Kunci pembungkus yang dipakai (mis. `users`), atau `null` bila array langsung. */
  sourceKey: string | null
  /** `true` bila data dibaca sebagai JSON Lines. */
  ndjson: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseNdjson(raw: string): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '') continue
    const parsed = JSON.parse(trimmed) as unknown
    if (!isRecord(parsed)) {
      throw new Error('Setiap baris NDJSON harus berupa objek JSON.')
    }
    rows.push(parsed)
  }
  return rows
}

export function parseJson(raw: string, options: JsonParseOptions = {}): JsonParseResult {
  const text = (raw ?? '').trim()
  if (text === '') return { rows: [], sourceKey: null, ndjson: false }

  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch (error) {
    // Bukan satu dokumen JSON — coba NDJSON sebelum menyerah.
    try {
      const rows = parseNdjson(text)
      return { rows, sourceKey: null, ndjson: true }
    } catch {
      throw new Error(
        `JSON tidak valid: ${error instanceof Error ? error.message : 'tidak dapat di-parse.'}`,
      )
    }
  }

  if (Array.isArray(parsed)) {
    return {
      rows: parsed.filter(isRecord),
      sourceKey: null,
      ndjson: false,
    }
  }

  if (isRecord(parsed)) {
    const preferred = options.tableName ? parsed[options.tableName] : undefined
    if (Array.isArray(preferred)) {
      return {
        rows: preferred.filter(isRecord),
        sourceKey: options.tableName ?? null,
        ndjson: false,
      }
    }

    const entry = Object.entries(parsed).find(([, value]) => Array.isArray(value))
    if (entry) {
      return {
        rows: (entry[1] as unknown[]).filter(isRecord),
        sourceKey: entry[0],
        ndjson: false,
      }
    }

    // Objek tunggal dianggap satu baris data.
    return { rows: [parsed], sourceKey: null, ndjson: false }
  }

  return { rows: [], sourceKey: null, ndjson: false }
}

/** Varian ringkas yang hanya mengembalikan barisnya. */
export function parseJsonRows(
  raw: string,
  tableName?: string,
): Array<Record<string, unknown>> {
  return parseJson(raw, { tableName }).rows
}
