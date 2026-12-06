/** Ukuran halaman default untuk daftar baris/tabel. */
export const DEFAULT_PAGE_SIZE = 50

/** Batas atas agar satu permintaan tidak menarik seluruh tabel. */
export const MAX_PAGE_SIZE = 500

/** Pilihan ukuran halaman yang ditampilkan di UI. */
export const PAGE_SIZE_OPTIONS = [25, 50, 100, 250] as const

/** Batas baris untuk ekspor cepat (di luar mode streaming). */
export const EXPORT_ROW_LIMIT = 10_000

export function clampPageSize(size: number | undefined | null): number {
  if (size === undefined || size === null || !Number.isFinite(size)) {
    return DEFAULT_PAGE_SIZE
  }
  const rounded = Math.floor(size)
  if (rounded < 1) return DEFAULT_PAGE_SIZE
  return Math.min(rounded, MAX_PAGE_SIZE)
}

/** Halaman minimal 1 (nomor halaman tidak boleh 0/negatif). */
export function clampPage(page: number | undefined | null): number {
  if (page === undefined || page === null || !Number.isFinite(page)) return 1
  return Math.max(1, Math.floor(page))
}

/** Offset SQL (`LIMIT … OFFSET …`) dari nomor halaman 1-based. */
export function pageOffset(page: number, pageSize: number): number {
  return (clampPage(page) - 1) * clampPageSize(pageSize)
}
