import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

export interface SessionPayload {
  sub: string
  iat: number
  exp: number
  jti: string
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url')
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function signSegment(segment: string, secret: string): string {
  return createHmac('sha256', secret).update(segment).digest('base64url')
}

export function createSessionToken(
  username: string,
  blowfishSecret: string,
  ttlSeconds = 43_200,
): { token: string; payload: SessionPayload } {
  const nowSec = Math.floor(Date.now() / 1000)
  const payload: SessionPayload = {
    sub: username,
    iat: nowSec,
    exp: nowSec + Math.max(60, ttlSeconds),
    jti: randomUUID(),
  }
  const encodedPayload = encodeBase64Url(JSON.stringify(payload))
  const signature = signSegment(encodedPayload, blowfishSecret)
  return {
    token: `${encodedPayload}.${signature}`,
    payload,
  }
}

export function verifySessionToken(
  token: string | undefined,
  blowfishSecret: string,
): SessionPayload | null {
  if (!token || !blowfishSecret) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null

  const [encodedPayload, providedSignature] = parts
  if (!encodedPayload || !providedSignature) return null

  const expectedSignature = signSegment(encodedPayload, blowfishSecret)
  const providedBuf = Buffer.from(providedSignature, 'utf8')
  const expectedBuf = Buffer.from(expectedSignature, 'utf8')
  if (providedBuf.length !== expectedBuf.length) {
    return null
  }
  if (!timingSafeEqual(providedBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(
      decodeBase64Url(encodedPayload),
    ) as Partial<SessionPayload>
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return null
    }
    const nowSec = Math.floor(Date.now() / 1000)
    if (parsed.exp <= nowSec) {
      return null
    }
    return parsed as SessionPayload
  } catch {
    return null
  }
}
