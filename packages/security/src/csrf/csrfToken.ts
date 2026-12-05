import { createHmac, timingSafeEqual } from 'node:crypto'

export function createCsrfToken(
  sessionId: string,
  blowfishSecret: string,
): string {
  return createHmac('sha256', blowfishSecret)
    .update(`csrf:${sessionId}`)
    .digest('base64url')
}

export function verifyCsrfToken(
  headerToken: string | undefined,
  cookieToken: string | undefined,
  sessionId: string,
  blowfishSecret: string,
): boolean {
  if (!headerToken || !cookieToken) return false
  const expected = createCsrfToken(sessionId, blowfishSecret)

  const expectedBuf = Buffer.from(expected, 'utf8')
  const headerBuf = Buffer.from(headerToken, 'utf8')
  const cookieBuf = Buffer.from(cookieToken, 'utf8')

  if (
    headerBuf.length !== expectedBuf.length ||
    cookieBuf.length !== expectedBuf.length
  ) {
    return false
  }

  return (
    timingSafeEqual(headerBuf, expectedBuf) &&
    timingSafeEqual(cookieBuf, expectedBuf)
  )
}
