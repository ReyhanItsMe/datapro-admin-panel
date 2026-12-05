import { describe, expect, it } from 'vitest'
import {
  LoginRateLimiter,
  createCsrfToken,
  createSessionToken,
  decryptSecret,
  encryptSecret,
  generateBlowfishSecret,
  hashPassword,
  isEncryptedPasswordFormat,
  isEncryptedSecret,
  isValidBlowfishSecret,
  verifyCsrfToken,
  verifyHashedPassword,
  verifyPlainPassword,
  verifySessionToken,
} from './index.js'

describe('@datapro/security', () => {
  it('generates a 64-character blowfish secret', () => {
    const secret = generateBlowfishSecret()
    expect(secret).toHaveLength(64)
    expect(isValidBlowfishSecret(secret)).toBe(true)
    expect(isValidBlowfishSecret('too-short')).toBe(false)
  })

  it('hashes and verifies scrypt passwords accurately', () => {
    const hashed = hashPassword('sekolah-aman-2026')
    expect(isEncryptedPasswordFormat(hashed)).toBe(true)
    expect(verifyHashedPassword('sekolah-aman-2026', hashed)).toBe(true)
    expect(verifyHashedPassword('salah', hashed)).toBe(false)
    expect(isEncryptedPasswordFormat('plaintext')).toBe(false)
  })

  it('verifies plain passwords in constant-time mode', () => {
    expect(verifyPlainPassword('root123', 'root123')).toBe(true)
    expect(verifyPlainPassword('root124', 'root123')).toBe(false)
  })

  it('signs and verifies session and CSRF tokens with blowfishSecret', () => {
    const secret = generateBlowfishSecret()
    const { token, payload } = createSessionToken('root', secret, 3600)

    const verified = verifySessionToken(token, secret)
    expect(verified?.sub).toBe('root')
    expect(verified?.jti).toBe(payload.jti)
    expect(verifySessionToken(token, generateBlowfishSecret())).toBeNull()

    const csrf = createCsrfToken(payload.jti, secret)
    expect(verifyCsrfToken(csrf, csrf, payload.jti, secret)).toBe(true)
    expect(verifyCsrfToken('wrong', csrf, payload.jti, secret)).toBe(false)
  })

  it('enforces login rate limiting after max failed attempts', () => {
    const limiter = new LoginRateLimiter(3, 60_000)
    expect(limiter.check('127.0.0.1').allowed).toBe(true)

    limiter.recordFailure('127.0.0.1')
    limiter.recordFailure('127.0.0.1')
    const third = limiter.recordFailure('127.0.0.1')
    expect(third.allowed).toBe(false)
    expect(third.retryAfterSeconds).toBeGreaterThan(0)

    limiter.reset('127.0.0.1')
    expect(limiter.check('127.0.0.1').allowed).toBe(true)
  })

  it('encrypts and decrypts connection credentials via AES-256-GCM vault', () => {
    const secret = generateBlowfishSecret()
    const cipher = encryptSecret('db-password-123', secret)
    expect(isEncryptedSecret(cipher)).toBe(true)
    expect(cipher).not.toContain('db-password-123')
    expect(decryptSecret(cipher, secret)).toBe('db-password-123')
    expect(decryptSecret('', secret)).toBe('')
  })
})
