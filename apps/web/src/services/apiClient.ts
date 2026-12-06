import type { ApiErrorPayload, ApiSuccessResponse } from '../types/api'

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Record<string, unknown>

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  timeoutMs?: number
}

const DEFAULT_BASE_URL = '/api/v1'
const DEFAULT_TIMEOUT_MS = 15_000

let csrfTokenCache: string | null = null
let unauthorizedHandler: (() => void) | null = null

export function setApiCsrfToken(token: string | null) {
  csrfTokenCache = token
}

export function getApiCsrfToken(): string | null {
  if (csrfTokenCache) return csrfTokenCache
  if (typeof document !== 'undefined') {
    const match = document.cookie.match(/(?:^|;\s*)datapro_csrf=([^;]+)/)
    if (match?.[1]) {
      return decodeURIComponent(match[1])
    }
  }
  return null
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers: customHeaders,
    method = 'GET',
    ...rest
  } = options

  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs)

  const headers = new Headers(customHeaders)
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }

  let serializedBody: BodyInit | undefined
  if (body !== undefined) {
    if (body instanceof FormData || typeof body === 'string') {
      serializedBody = body
    } else {
      headers.set('Content-Type', 'application/json')
      serializedBody = JSON.stringify(body)
    }
  }

  if (isMutatingMethod(method)) {
    const csrf = getApiCsrfToken()
    if (csrf && !headers.has('X-CSRF-Token')) {
      headers.set('X-CSRF-Token', csrf)
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${DEFAULT_BASE_URL}${normalizedPath}`

  try {
    const response = await globalThis.fetch(url, {
      ...rest,
      method,
      headers,
      body: serializedBody,
      credentials: 'include',
      signal: controller.signal,
    })

    const contentType = response.headers.get('content-type') ?? ''
    const isJson = contentType.includes('application/json')
    const parsed: unknown = isJson ? await response.json() : await response.text()

    if (!response.ok) {
      if (response.status === 401 && unauthorizedHandler) {
        unauthorizedHandler()
      }

      if (parsed && typeof parsed === 'object') {
        const errPayload = parsed as Partial<ApiErrorPayload>
        throw new ApiClientError(
          errPayload.message ?? `Permintaan gagal (${response.status})`,
          response.status,
          errPayload.code ?? 'HTTP_ERROR',
          errPayload.details,
        )
      }

      throw new ApiClientError(
        typeof parsed === 'string' && parsed.trim()
          ? parsed
          : `Permintaan gagal (${response.status})`,
        response.status,
        'HTTP_ERROR',
      )
    }

    if (
      parsed &&
      typeof parsed === 'object' &&
      'success' in parsed &&
      (parsed as ApiSuccessResponse<T>).success === true &&
      'data' in parsed
    ) {
      return (parsed as ApiSuccessResponse<T>).data
    }

    return parsed as T
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiClientError(
        'Permintaan melebihi batas waktu (timeout).',
        408,
        'REQUEST_TIMEOUT',
      )
    }
    throw new ApiClientError(
      error instanceof Error
        ? error.message
        : 'Gagal terhubung ke server lokal DataPro.',
      0,
      'NETWORK_ERROR',
    )
  } finally {
    globalThis.clearTimeout(timeoutId)
  }
}

export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: 'DELETE', body: options?.body }),
}
