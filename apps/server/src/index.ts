import { createServer } from './bootstrap/app.js'

const host = process.env.DATAPRO_HOST ?? '127.0.0.1'
const port = Number(process.env.DATAPRO_PORT ?? 8080)

async function main() {
  const app = createServer()

  try {
    await app.listen({ host, port })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

void main()
