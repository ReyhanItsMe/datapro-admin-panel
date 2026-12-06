import net from 'node:net'
import { Client, type ConnectConfig } from 'ssh2'

export interface SshTunnelOpenOptions {
  sshHost: string
  sshPort: number
  sshUsername: string
  sshPassword?: string
  sshPrivateKey?: string
  targetHost: string
  targetPort: number
  timeoutMs?: number
}

export interface ActiveSshTunnel {
  connectionId: string
  localHost: string
  localPort: number
  server: net.Server
  client: Client
}

class SshTunnelService {
  private readonly tunnels = new Map<string, ActiveSshTunnel>()

  async openTunnel(
    connectionId: string,
    opts: SshTunnelOpenOptions,
  ): Promise<{ localHost: string; localPort: number }> {
    await this.closeTunnel(connectionId)

    const client = new Client()
    const connectConfig: ConnectConfig = {
      host: opts.sshHost,
      port: opts.sshPort > 0 ? opts.sshPort : 22,
      username: opts.sshUsername,
      readyTimeout: opts.timeoutMs ?? 12_000,
    }

    if (opts.sshPrivateKey && opts.sshPrivateKey.trim().length > 0) {
      connectConfig.privateKey = opts.sshPrivateKey
      if (opts.sshPassword) {
        connectConfig.passphrase = opts.sshPassword
      }
    } else if (opts.sshPassword) {
      connectConfig.password = opts.sshPassword
    }

    await new Promise<void>((resolve, reject) => {
      const onError = (err: Error) => {
        client.removeListener('ready', onReady)
        reject(new Error(`SSH tunnel gagal terhubung: ${err.message}`))
      }
      const onReady = () => {
        client.removeListener('error', onError)
        resolve()
      }
      client.once('error', onError)
      client.once('ready', onReady)
      client.connect(connectConfig)
    })

    const server = net.createServer((localSocket) => {
      client.forwardOut(
        localSocket.remoteAddress ?? '127.0.0.1',
        localSocket.remotePort ?? 0,
        opts.targetHost || '127.0.0.1',
        opts.targetPort,
        (err, stream) => {
          if (err) {
            localSocket.destroy()
            return
          }
          localSocket.pipe(stream)
          stream.pipe(localSocket)
          localSocket.on('error', () => stream.destroy())
          stream.on('error', () => localSocket.destroy())
        },
      )
    })

    await new Promise<void>((resolve, reject) => {
      server.once('error', (err) => {
        try {
          client.end()
        } catch {
          // ignore
        }
        reject(new Error(`Gagal membuka port lokal SSH tunnel: ${err.message}`))
      })
      server.listen(0, '127.0.0.1', () => resolve())
    })

    const address = server.address()
    if (!address || typeof address === 'string') {
      server.close()
      client.end()
      throw new Error('Port lokal SSH tunnel tidak valid.')
    }

    this.tunnels.set(connectionId, {
      connectionId,
      localHost: '127.0.0.1',
      localPort: address.port,
      server,
      client,
    })

    return { localHost: '127.0.0.1', localPort: address.port }
  }

  async closeTunnel(connectionId: string): Promise<void> {
    const active = this.tunnels.get(connectionId)
    if (!active) return
    this.tunnels.delete(connectionId)

    await new Promise<void>((resolve) => {
      try {
        active.server.close(() => resolve())
      } catch {
        resolve()
      }
    })
    try {
      active.client.end()
    } catch {
      // ignore
    }
  }

  /** Tutup semua tunnel aktif (dipakai saat server dimatikan). */
  async closeAll(): Promise<number> {
    const ids = [...this.tunnels.keys()]
    await Promise.all(ids.map((id) => this.closeTunnel(id)))
    return ids.length
  }

  getTunnelEndpoint(
    connectionId: string,
  ): { localHost: string; localPort: number } | null {
    const active = this.tunnels.get(connectionId)
    if (!active) return null
    return { localHost: active.localHost, localPort: active.localPort }
  }
}

export const sshTunnelService = new SshTunnelService()
