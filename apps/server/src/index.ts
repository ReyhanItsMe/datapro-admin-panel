import os from 'node:os'
import path from 'node:path'
import { createServer } from './bootstrap/app.js'
import { resolveWebDistDir } from './bootstrap/staticWeb.js'
import { loadRuntimeConfig } from './config/authConfig.js'
import { normalizeError } from './errors/errorNormalizer.js'
import { formatBanner, resolveColor, resolveDisplayUrl, resolveLogFormat } from './logging/index.js'
import { resolveStorageDir } from './services/settingsService.js'
import { APP_VERSION, isBuildStale, readManifestVersion } from './version.js'

/** Batas waktu menutup server sebelum proses dipaksa keluar. */
const SHUTDOWN_TIMEOUT_MS = 10_000

/**
 * Kesalahan saat startup (konfigurasi ditolak, port terpakai) dicetak sebagai
 * pesan yang bisa dibaca — bukan stack trace Node mentah. Stack hanya muncul
 * untuk bug yang tidak terduga.
 */
function failFast(error: unknown, hint?: string): never {
  const normalized = normalizeError(error)
  // Baris lanjutan pesan (mis. daftar temuan kebijakan) diberi indentasi.
  const messageLines = normalized.message.split('\n')
  const lines = [``, `\u2717 ${messageLines[0] ?? ''}`, ...messageLines.slice(1).map((line) => `  ${line}`)]
  if (normalized.code !== 'CONFIGURATION_ERROR' && error instanceof Error && error.stack) {
    lines.push(error.stack.split('\n').slice(1, 6).map((line) => `    ${line.trim()}`).join('\n'))
  }
  if (hint) lines.push(``, `  ${hint}`)
  lines.push(``)
  console.error(lines.join('\n'))
  process.exit(1)
}

async function main() {
  const initialConfig = loadRuntimeConfig()
  const host = process.env.DATAPRO_HOST ?? initialConfig.server.host
  const port = Number(process.env.DATAPRO_PORT ?? initialConfig.server.port)

  // Kode yang berjalan berasal dari `dist`; kalau sumbernya sudah lebih baru,
  // pengguna harus tahu — bukan disajikan log/perilaku versi lama tanpa penjelasan.
  const repoRoot = path.resolve(import.meta.dirname, '../../..')
  const manifestVersion = readManifestVersion(repoRoot)

  let app: ReturnType<typeof createServer>
  try {
    app = createServer()
  } catch (error) {
    failFast(error, 'Periksa datapro.config.json, atau jalankan: npm run setup -- --force')
  }

  try {
    await app.listen({ host, port })
  } catch (error) {
    const code = (error as { code?: string }).code
    failFast(
      error,
      code === 'EADDRINUSE'
        ? `Port ${port} sudah dipakai. Coba: npm start -- --port ${port + 1}`
        : undefined,
    )
  }

  if (isBuildStale(APP_VERSION, manifestVersion)) {
    app.log.warn(
      `Kode server yang berjalan masih v${APP_VERSION}, sedangkan sumber sudah v${manifestVersion}. ` +
        'Jalankan: npm run build',
    )
  }

  // Ringkasan sekali di awal; pada mode json cukup satu baris terstruktur.
  const lanAddress =
    host === '0.0.0.0' || host === '::'
      ? (Object.values(os.networkInterfaces())
          .flat()
          .find((entry) => entry && entry.family === 'IPv4' && !entry.internal)?.address ?? null)
      : null
  const url = resolveDisplayUrl(host, port, lanAddress)
  const format = resolveLogFormat()
  if (format === 'pretty') {
    const repoRoot = path.resolve(import.meta.dirname, '../../..')
    const webDist = resolveWebDistDir(repoRoot)
    process.stdout.write(
      formatBanner({
        version: APP_VERSION,
        url,
        username: initialConfig.auth.username,
        passwordEnabled: Boolean(initialConfig.auth.password),
        storageDir: resolveStorageDir(initialConfig),
        webUiDir: webDist,
        logFormat: format,
        logLevel: process.env.LOG_LEVEL ?? 'info',
        color: resolveColor(),
      }),
    )
  } else {
    app.log.info(
      {
        url,
        version: APP_VERSION,
        username: initialConfig.auth.username,
        storage: resolveStorageDir(initialConfig),
      },
      'DataPro siap',
    )
  }

  let shuttingDown = false

  const shutdown = (signal: string) => {
    if (shuttingDown) {
      app.log.warn(`Sinyal ${signal} diterima lagi — penghentian masih berjalan.`)
      return
    }
    shuttingDown = true
    app.log.info(`Menerima ${signal}, menutup server…`)

    // Jaring pengaman: bila ada langkah cleanup yang menggantung, jangan biarkan
    // proses hidup selamanya.
    const forceExit = setTimeout(() => {
      app.log.error('Penutupan melebihi batas waktu, proses dihentikan paksa.')
      process.exit(1)
    }, SHUTDOWN_TIMEOUT_MS)
    forceExit.unref()

    app
      .close()
      .then(() => {
        clearTimeout(forceExit)
        app.log.info('Server berhenti dengan bersih.')
        process.exit(0)
      })
      .catch((error: unknown) => {
        clearTimeout(forceExit)
        app.log.error(error)
        process.exit(1)
      })
  }

  // Sebelum v0.31.0 tidak ada handler sinyal sama sekali: interval scheduler,
  // tunnel SSH, dan koneksi database ditinggal terbuka saat proses berhenti.
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

void main()
