import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'

/** Host yang dianggap lokal sehingga tidak terekspos ke jaringan. */
const LOOPBACK_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  '::1',
  '::ffff:127.0.0.1',
  '[::1]',
])

export type RemoteAccessSeverity = 'error' | 'warning'

export interface RemoteAccessFinding {
  severity: RemoteAccessSeverity
  code: string
  message: string
}

export interface RemoteAccessAssessment {
  /** `true` bila server bind ke alamat non-loopback (dapat diakses jaringan). */
  exposed: boolean
  host: string
  findings: RemoteAccessFinding[]
  /** `false` bila ada finding bertingkat `error`. */
  allowed: boolean
  /** Override eksplisit `DATAPRO_ALLOW_INSECURE_REMOTE=true`. */
  overrideActive: boolean
}

const INSECURE_REMOTE_ENV = 'DATAPRO_ALLOW_INSECURE_REMOTE'

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.trim().toLowerCase())
}

/**
 * Evaluasi kebijakan remote access (PRD §7):
 * - Remote access mati secara default (`127.0.0.1`).
 * - Mengaktifkannya wajib disertai autentikasi: password tidak boleh kosong
 *   dan `allowNoPassword` tidak boleh aktif.
 * - Tanpa TLS, koneksi jaringan hanya diberi peringatan (deployment HTTPS
 *   berada di luar tanggung jawab proses ini).
 */
export function assessRemoteAccessPolicy(
  config: RuntimeConfig,
  env: NodeJS.ProcessEnv = process.env,
): RemoteAccessAssessment {
  const host = config.server.host.trim()
  const exposed = !isLoopbackHost(host)
  const overrideActive = env[INSECURE_REMOTE_ENV]?.toLowerCase() === 'true'
  const findings: RemoteAccessFinding[] = []

  if (exposed) {
    findings.push({
      severity: 'warning',
      code: 'REMOTE_ACCESS_ENABLED',
      message: `Server bind ke "${host}" sehingga dapat diakses dari jaringan. Pastikan hanya jaringan tepercaya yang menjangkau port ${config.server.port}.`,
    })
  }

  const hasPassword = config.auth.password.trim().length > 0
  const authDisabled = config.auth.allowNoPassword

  if (exposed && (authDisabled || !hasPassword)) {
    findings.push({
      severity: 'error',
      code: 'REMOTE_ACCESS_WITHOUT_AUTH',
      message:
        'Remote access tidak boleh aktif tanpa autentikasi. Set password admin (dan nonaktifkan "allowNoPassword") sebelum bind ke alamat non-loopback.',
    })
  }

  if (exposed && hasPassword && !config.auth.encryptedPassword) {
    findings.push({
      severity: 'warning',
      code: 'PLAINTEXT_ADMIN_PASSWORD',
      message:
        'Password admin tersimpan sebagai plaintext. Jalankan "npm run generate:password" untuk menyimpan hash terenkripsi sebelum mengaktifkan remote access.',
    })
  }

  if (exposed) {
    findings.push({
      severity: 'warning',
      code: 'REMOTE_ACCESS_WITHOUT_TLS',
      message:
        'Server tidak menyediakan TLS. Tempatkan di belakang reverse proxy HTTPS (Caddy/Nginx) untuk lalu lintas jaringan.',
    })
  }

  const allowed =
    overrideActive || findings.every((finding) => finding.severity !== 'error')

  return { exposed, host, findings, allowed, overrideActive }
}

/**
 * Validasi saat startup: melempar `AppError('CONFIGURATION_ERROR')` bila
 * konfigurasi remote access melanggar kebijakan keamanan.
 * Peringatan (warning) dikembalikan agar bisa dicatat ke log.
 */
export function assertRemoteAccessPolicy(
  config: RuntimeConfig,
  env: NodeJS.ProcessEnv = process.env,
): RemoteAccessAssessment {
  const assessment = assessRemoteAccessPolicy(config, env)
  if (assessment.allowed) return assessment

  const blocking = assessment.findings.filter((f) => f.severity === 'error')
  const detail = blocking.map((f) => `- ${f.message}`).join('\n')
  throw new AppError(
    'CONFIGURATION_ERROR',
    `Konfigurasi remote access tidak aman:\n${detail}\nSet ${INSECURE_REMOTE_ENV}=true hanya bila Anda benar-benar memahami risikonya.`,
  )
}
