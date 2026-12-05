import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiClientError,
  apiClient,
  setApiCsrfToken,
  setUnauthorizedHandler,
} from './apiClient'

describe('apiClient', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    setApiCsrfToken(null)
    setUnauthorizedHandler(null)
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('unwraps standard ApiSuccessResponse envelope', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { status: 'ok', version: '0.9.0' },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    )

    const data = await apiClient.get<{ status: string; version: string }>(
      '/system/health',
    )
    expect(data).toEqual({ status: 'ok', version: '0.9.0' })
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/v1/system/health',
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
      }),
    )
  })

  it('attaches X-CSRF-Token on mutating POST requests', async () => {
    setApiCsrfToken('csrf-test-token')
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await apiClient.post('/connections', { name: 'Local DB' })
    const [, init] = vi.mocked(globalThis.fetch).mock.calls[0]
    const headers = init?.headers as Headers
    expect(headers.get('X-CSRF-Token')).toBe('csrf-test-token')
    expect(headers.get('Content-Type')).toBe('application/json')
  })

  it('normalizes API errors and invokes unauthorized handler on 401', async () => {
    const onUnauth = vi.fn()
    setUnauthorizedHandler(onUnauth)

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          code: 'UNAUTHORIZED',
          message: 'Sesi berakhir',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    )

    await expect(apiClient.get('/connections')).rejects.toBeInstanceOf(
      ApiClientError,
    )
    expect(onUnauth).toHaveBeenCalledTimes(1)
  })
})
