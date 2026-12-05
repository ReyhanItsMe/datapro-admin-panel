import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto'

const VAULT_PREFIX = 'enc$v1'

function deriveKey(blowfishSecret: string): Buffer {
  return createHash('sha256').update(blowfishSecret, 'utf8').digest()
}

export function isEncryptedSecret(value: string): boolean {
  const parts = value.split('$')
  return parts.length === 5 && `${parts[0]}$${parts[1]}` === VAULT_PREFIX
}

export function encryptSecret(
  plainText: string,
  blowfishSecret: string,
): string {
  if (!plainText) return ''
  const key = deriveKey(blowfishSecret)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ])
  const authTag = cipher.getAuthTag()
  return `${VAULT_PREFIX}$${iv.toString('hex')}$${authTag.toString('hex')}$${encrypted.toString('hex')}`
}

export function decryptSecret(
  encryptedValue: string,
  blowfishSecret: string,
): string {
  if (!encryptedValue) return ''
  if (!isEncryptedSecret(encryptedValue)) {
    return encryptedValue
  }

  const parts = encryptedValue.split('$')
  const iv = Buffer.from(parts[2], 'hex')
  const authTag = Buffer.from(parts[3], 'hex')
  const payload = Buffer.from(parts[4], 'hex')

  const key = deriveKey(blowfishSecret)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(authTag)

  const decrypted = Buffer.concat([
    decipher.update(payload),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}
