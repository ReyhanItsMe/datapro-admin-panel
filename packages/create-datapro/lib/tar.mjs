/**
 * Pembaca arsip `.tar.gz` tanpa dependensi.
 *
 * `npx create-datapro` harus jalan di mesin yang belum punya apa pun — termasuk
 * Termux dan Windows tanpa `tar` yang seragam — jadi ekstraksi dilakukan di JS,
 * bukan dengan memanggil perintah sistem. Arsip aplikasi hanya ~1 MB, jadi
 * seluruh isinya dibaca ke memori sekaligus.
 */

import zlib from 'node:zlib'

const BLOCK = 512

function readString(buffer, offset, length) {
  const slice = buffer.subarray(offset, offset + length)
  const end = slice.indexOf(0)
  return slice.subarray(0, end === -1 ? slice.length : end).toString('utf8')
}

/** Ukuran bisa ditulis sebagai oktal atau basis-256 (untuk berkas besar). */
function readSize(buffer, offset) {
  if ((buffer[offset] & 0x80) !== 0) {
    let size = 0
    for (let i = 1; i < 12; i += 1) size = size * 256 + buffer[offset + i]
    return size
  }
  const raw = readString(buffer, offset, 12).trim()
  return raw.length === 0 ? 0 : Number.parseInt(raw, 8)
}

function isZeroBlock(buffer, offset) {
  for (let i = 0; i < BLOCK; i += 1) {
    if (buffer[offset + i] !== 0) return false
  }
  return true
}

/** Catatan pax: `<panjang> <kunci>=<nilai>\n`. */
export function parsePaxRecords(text) {
  const records = {}
  let index = 0
  while (index < text.length) {
    const space = text.indexOf(' ', index)
    if (space === -1) break
    const length = Number.parseInt(text.slice(index, space), 10)
    if (!Number.isFinite(length) || length <= 0) break
    const record = text.slice(space + 1, index + length - 1)
    const equals = record.indexOf('=')
    if (equals > 0) records[record.slice(0, equals)] = record.slice(equals + 1)
    index += length
  }
  return records
}

/**
 * Baca isi arsip tar (belum gzip) menjadi daftar entri.
 *
 * @param {Buffer} buffer
 * @returns {Array<{ name: string, type: 'file' | 'dir', data: Buffer, mode: number }>}
 */
export function readTarEntries(buffer) {
  const entries = []
  let offset = 0
  let paxPath = null

  while (offset + BLOCK <= buffer.length) {
    if (isZeroBlock(buffer, offset)) break

    const typeflag = String.fromCharCode(buffer[offset + 156] || 48)
    const size = readSize(buffer, offset + 124)
    const mode = Number.parseInt(readString(buffer, offset + 100, 8).trim() || '644', 8)
    const prefix = readString(buffer, offset + 345, 155)
    const rawName = readString(buffer, offset, 100)
    const dataStart = offset + BLOCK
    const padded = Math.ceil(size / BLOCK) * BLOCK

    // Header pax: mengubah nama entri berikutnya (nama panjang / UTF-8).
    if (typeflag === 'x' || typeflag === 'X') {
      const records = parsePaxRecords(buffer.subarray(dataStart, dataStart + size).toString('utf8'))
      if (records.path) paxPath = records.path
      offset = dataStart + padded
      continue
    }
    if (typeflag === 'g') {
      offset = dataStart + padded
      continue
    }

    const name = paxPath ?? (prefix ? `${prefix}/${rawName}` : rawName)
    paxPath = null

    if (typeflag === '5' || name.endsWith('/')) {
      entries.push({ name: name.replace(/\/+$/, ''), type: 'dir', data: Buffer.alloc(0), mode })
    } else if (typeflag === '0' || typeflag === '\u0000' || typeflag === '7') {
      entries.push({ name, type: 'file', data: buffer.subarray(dataStart, dataStart + size), mode })
    }
    // Tipe lain (symlink, perangkat) diabaikan: paket npm tidak memakainya.

    offset = dataStart + padded
  }

  return entries
}

/** Buang komponen path pertama (`package/…`) dan tolak path berbahaya. */
export function normalizeEntryPath(name, strip = 1) {
  const parts = name.split('/').filter((part) => part.length > 0 && part !== '.')
  if (parts.some((part) => part === '..')) return null
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return null
  const rest = parts.slice(strip)
  return rest.length === 0 ? null : rest.join('/')
}

export function extractTarGz(gzBuffer, { strip = 1 } = {}) {
  const archive = zlib.gunzipSync(gzBuffer)
  return readTarEntries(archive)
    .map((entry) => ({ ...entry, path: normalizeEntryPath(entry.name, strip) }))
    .filter((entry) => entry.path !== null)
}
