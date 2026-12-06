import { generateBlowfishSecret } from '@datapro/security'
import { describe, expect, it } from 'vitest'
import type { RuntimeConfig } from '../config/authConfig.js'
import { AppError } from '../errors/appError.js'
import {
  assertRemoteAccessPolicy,
  assessRemoteAccessPolicy,
  isLoopbackHost,
} from './remoteAccessGuard.js'

function makeConfig(overrides: {
  host?: string
  password?: string
  allowNoPassword?: boolean
  encryptedPassword?: boolean
}): RuntimeConfig {
  return {
    auth: {
      blowfishSecret: generateBlowfishSecret(),
      username: 'root',
      password: overrides.password ?? '',
      encryptedPassword: overrides.encryptedPassword ?? false,
      allowNoPassword: overrides.allowNoPassword ?? true,
      sessionTtlSeconds: 3600,
    },
    server: { host: overrides.host ?? '127.0.0.1', port: 8080 },
    storage: { dir: './storage' },
  }
}

const EMPTY_ENV: NodeJS.ProcessEnv = {}

describe('isLoopbackHost', () => {
  it('mengenali seluruh bentuk alamat loopback', () => {
    expect(isLoopbackHost('127.0.0.1')).toBe(true)
    expect(isLoopbackHost('localhost')).toBe(true)
    expect(isLoopbackHost('::1')).toBe(true)
    expect(isLoopbackHost(' 127.0.0.1 ')).toBe(true)
    expect(isLoopbackHost('0.0.0.0')).toBe(false)
    expect(isLoopbackHost('192.168.1.10')).toBe(false)
  })
})

describe('assessRemoteAccessPolicy', () => {
  it('meloloskan konfigurasi lokal default tanpa temuan', () => {
    const result = assessRemoteAccessPolicy(makeConfig({}), EMPTY_ENV)
    expect(result.exposed).toBe(false)
    expect(result.allowed).toBe(true)
    expect(result.findings).toHaveLength(0)
  })

  it('menolak bind non-loopback tanpa autentikasi', () => {
    const result = assessRemoteAccessPolicy(
      makeConfig({ host: '0.0.0.0', allowNoPassword: true }),
      EMPTY_ENV,
    )
    expect(result.exposed).toBe(true)
    expect(result.allowed).toBe(false)
    const codes = result.findings.map((finding) => finding.code)
    expect(codes).toContain('REMOTE_ACCESS_WITHOUT_AUTH')
    expect(codes).toContain('REMOTE_ACCESS_WITHOUT_TLS')
  })

  it('menolak bind non-loopback dengan password kosong meski allowNoPassword false', () => {
    const result = assessRemoteAccessPolicy(
      makeConfig({ host: '192.168.1.10', allowNoPassword: false, password: '' }),
      EMPTY_ENV,
    )
    expect(result.allowed).toBe(false)
  })

  it('mengizinkan bind non-loopback bila password terenkripsi aktif (dengan peringatan TLS)', () => {
    const result = assessRemoteAccessPolicy(
      makeConfig({
        host: '0.0.0.0',
        allowNoPassword: false,
        password: '$2b$10$hash',
        encryptedPassword: true,
      }),
      EMPTY_ENV,
    )
    expect(result.allowed).toBe(true)
    const warnings = result.findings.filter((f) => f.severity === 'warning')
    expect(warnings.map((f) => f.code)).toContain('REMOTE_ACCESS_WITHOUT_TLS')
    expect(result.findings.some((f) => f.severity === 'error')).toBe(false)
  })

  it('memberi peringatan plaintext password saat remote access aktif', () => {
    const result = assessRemoteAccessPolicy(
      makeConfig({
        host: '0.0.0.0',
        allowNoPassword: false,
        password: 'plaintext',
        encryptedPassword: false,
      }),
      EMPTY_ENV,
    )
    expect(result.findings.map((f) => f.code)).toContain('PLAINTEXT_ADMIN_PASSWORD')
  })

  it('dapat di-override secara eksplisit lewat env', () => {
    const result = assessRemoteAccessPolicy(
      makeConfig({ host: '0.0.0.0', allowNoPassword: true }),
      { DATAPRO_ALLOW_INSECURE_REMOTE: 'true' },
    )
    expect(result.overrideActive).toBe(true)
    expect(result.allowed).toBe(true)
  })
})

describe('assertRemoteAccessPolicy', () => {
  it('melempar AppError CONFIGURATION_ERROR untuk konfigurasi tidak aman', () => {
    expect(() =>
      assertRemoteAccessPolicy(
        makeConfig({ host: '0.0.0.0', allowNoPassword: true }),
        EMPTY_ENV,
      ),
    ).toThrowError(AppError)

    try {
      assertRemoteAccessPolicy(
        makeConfig({ host: '0.0.0.0', allowNoPassword: true }),
        EMPTY_ENV,
      )
    } catch (error) {
      expect((error as AppError).code).toBe('CONFIGURATION_ERROR')
      expect((error as AppError).statusCode).toBe(500)
      expect((error as AppError).message).toContain('DATAPRO_ALLOW_INSECURE_REMOTE')
    }
  })

  it('tidak melempar untuk konfigurasi lokal', () => {
    expect(() =>
      assertRemoteAccessPolicy(makeConfig({}), EMPTY_ENV),
    ).not.toThrow()
  })
})
