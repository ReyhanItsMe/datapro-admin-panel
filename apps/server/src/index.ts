import { createServer } from './bootstrap/app.js'
import { loadRuntimeConfig } from './config/authConfig.js'

/** Batas waktu menutup server sebelum proses dipaksa keluar. */
const SHUTDOWN_TIMEOUT_MS = 10_000

async function main() {
  const initialConfig = loadRuntimeConfig()
  const host = process.env.DATAPRO_HOST ?? initialConfig.server.host
  const port = Number(process.env.DATAPRO_PORT ?? initialConfig.server.port)

  const app = createServer()

  try {
    await app.listen({ host, port })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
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
