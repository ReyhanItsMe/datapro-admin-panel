/**
 * Satu sumber kebenaran untuk identitas aplikasi.
 *
 * Sebelumnya versi ditulis ulang di `routes/system.ts`, `AboutPage.tsx`, dan
 * setiap `package.json`. Nilai di sini dipakai endpoint `/api/v1/system/info`
 * dan banner startup; berkas manifest tetap sumbernya, jadi saat versi dinaikkan
 * ubah `package.json` **dan** konstanta ini bersama-sama (dijaga oleh uji).
 */

import fs from 'node:fs'
import path from 'node:path'

export const APP_NAME = 'DataPro Admin Panel'
export const APP_VERSION = '1.2.1'

/**
 * Versi dari `package.json` di akar repo — dibaca saat runtime.
 *
 * `dist` yang tertinggal (mis. `node dist/index.js` setelah `git pull` tanpa
 * `npm run build`) akan membawa `APP_VERSION` lama. Perbandingan keduanya
 * memunculkan peringatan alih-alih diam-diam menyajikan kode usang.
 */
export function readManifestVersion(repoRoot: string): string | null {
  try {
    const raw = fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')
    const parsed = JSON.parse(raw) as { version?: unknown }
    return typeof parsed.version === 'string' ? parsed.version : null
  } catch {
    return null
  }
}

/** `true` bila `dist` yang berjalan lebih tua daripada sumbernya. */
export function isBuildStale(runningVersion: string, manifestVersion: string | null): boolean {
  return manifestVersion !== null && manifestVersion !== runningVersion
}
