import { describe, expect, it } from 'vitest'
import {
  REDACTED,
  REDACTED_PRIVATE_KEY,
  createLoggerRedactOptions,
  redactObject,
  redactSecrets,
} from './secretRedactor.js'

describe('secretRedactor', () => {
  it('meredaksi pasangan key-value sensitif pada JSON dan query string', () => {
    const raw =
      '{"username":"root","password":"S3cr3t!","token":"abc123"} db=app&password=topsecret'
    const redacted = redactSecrets(raw)
    expect(redacted).not.toContain('S3cr3t!')
    expect(redacted).not.toContain('abc123')
    expect(redacted).not.toContain('topsecret')
    expect(redacted).toContain(REDACTED)
    expect(redacted).toContain('"username":"root"')
  })

  it('meredaksi kredensial pada URI koneksi database', () => {
    const redacted = redactSecrets(
      'postgres://admin:rahasia@10.0.0.2:5432/production',
    )
    expect(redacted).toBe(`postgres://admin:${REDACTED}@10.0.0.2:5432/production`)
  })

  it('meredaksi header Authorization dan Cookie', () => {
    const redacted = redactSecrets(
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload\nCookie: datapro_session=abc; datapro_csrf=xyz',
    )
    expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiJ9')
    expect(redacted).not.toContain('datapro_session=abc')
    expect(redacted).not.toContain('xyz')
  })

  it('mengganti blok private key secara utuh', () => {
    const raw =
      'SSL key: -----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY----- selesai'
    const redacted = redactSecrets(raw)
    expect(redacted).toContain(REDACTED_PRIVATE_KEY)
    expect(redacted).not.toContain('MIIEow')
  })

  it('menjaga teks biasa tetap utuh', () => {
    const raw = 'Koneksi ke db.local:3306 berhasil dalam 12 ms.'
    expect(redactSecrets(raw)).toBe(raw)
  })

  it('meredaksi objek bersarang berdasarkan nama key tanpa memutasi aslinya', () => {
    const input = {
      connection: {
        host: 'db.local',
        password: 'p@ss',
        ssh: { sshPassword: 'rahasia', sshHost: 'bastion' },
      },
      items: [{ token: 't-1', name: 'aman' }],
    }
    const redacted = redactObject(input)
    expect(redacted.connection.password).toBe(REDACTED)
    expect(redacted.connection.ssh.sshPassword).toBe(REDACTED)
    expect(redacted.connection.host).toBe('db.local')
    expect(redacted.items[0]?.token).toBe(REDACTED)
    expect(redacted.items[0]?.name).toBe('aman')
    expect(input.connection.password).toBe('p@ss')
  })

  it('mencegah rekursi tak berujung pada objek melingkar', () => {
    const cyclic: Record<string, unknown> = { name: 'root' }
    cyclic.self = cyclic
    expect(() => redactObject(cyclic)).not.toThrow()
  })

  it('menyediakan opsi redact untuk logger Fastify', () => {
    const options = createLoggerRedactOptions()
    expect(options.censor).toBe(REDACTED)
    expect(options.paths).toContain('req.headers.cookie')
    expect(options.paths).toContain('*.password')
  })
})
