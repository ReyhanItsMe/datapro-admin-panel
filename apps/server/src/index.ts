import { createServer } from './bootstrap/app.js'
import { loadRuntimeConfig } from './config/authConfig.js'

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
}

void main()
