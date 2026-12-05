import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'

const SCRYPT_PREFIX = 'scrypt'
const SCRYPT_KEYLEN = 64
const SCRYPT_COST = 16384
const SCRYPT_BLOCK_SIZE = 8
const SCRYPT_PARALLELIZATION = 1

/**
 * Menghasilkan secret 64-karakter heksadesimal (mirip blowfish_secret phpMyAdmin).
 */
export function generateBlowfishSecret(): string {
  return randomBytes(32).toString('hex')
}

export function isValidBlowfishSecret(secret: string): boolean {
  return typeof secret === 'string' && secret.trim().length >= 64
}

export function isEncryptedPasswordFormat(value: string): boolean {
  const parts = value.split('$')
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    return false
  }
  return /^[a-f0-9]{32}$/i.test(parts[1]) && /^[a-f0-9]{128}$/i.test(parts[2])
}

/**
 * Mengenkripsi (hash) password dengan scrypt + salt acak 16-byte.
 * Format: scrypt$<saltHex>$<derivedHex>
 */
export function hashPassword(plainPassword: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(plainPassword, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
  })
  return `${SCRYPT_PREFIX}$${salt}$${derived.toString('hex')}`
}

/**
 * Memverifikasi password input terhadap hash scrypt$<salt>$<hash>.
 */
export function verifyHashedPassword(
  plainPassword: string,
  storedHash: string,
): boolean {
  if (!isEncryptedPasswordFormat(storedHash)) {
    return false
  }
  const [, saltHex, hashHex] = storedHash.split('$')
  const expected = Buffer.from(hashHex, 'hex')
  const actual = scryptSync(plainPassword, saltHex, expected.length, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
  })
  if (actual.length !== expected.length) {
    return false
  }
  return timingSafeEqual(actual, expected)
}

/**
 * Membandingkan password plain-text secara constant-time untuk mode encryptedPassword=false.
 */
export function verifyPlainPassword(
  inputPassword: string,
  configuredPassword: string,
): boolean {
  const inputDigest = createHash('sha256').update(inputPassword, 'utf8').digest()
  const configDigest = createHash('sha256')
    .update(configuredPassword, 'utf8')
    .digest()
  return (
    timingSafeEqual(inputDigest, configDigest) &&
    inputPassword === configuredPassword
  )
}
