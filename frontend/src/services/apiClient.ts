import { AUTH_TOKEN_KEY } from '#/lib/constants'
import type { FieldError } from '#/types/api'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1'
const REQUEST_TIMEOUT_MS = 15_000

/**
 * A failed API call. Carries the HTTP status and any per-field validation
 * errors, so forms can show messages inline rather than as one generic string.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: Array<FieldError>
  readonly requestId?: string

  constructor(
    message: string,
    status: number,
    code = 'error',
    fieldErrors: Array<FieldError> = [],
    requestId?: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
    this.requestId = requestId
  }

  /** Message for a specific form field, if the backend flagged one. */
  fieldError(field: string) {
    return this.fieldErrors.find((error) => error.field === field)?.message
  }

  get isNetworkError() {
    return this.status === 0
  }

  get isUnauthorized() {
    return this.status === 401
  }
}

// --- token storage ----------------------------------------------------------
export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY)
  } catch {
    return null // private mode / storage disabled
  }
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return
  try {
    if (token) window.localStorage.setItem(AUTH_TOKEN_KEY, token)
    else window.localStorage.removeItem(AUTH_TOKEN_KEY)
  } catch {
    /* storage unavailable — the session simply won't persist across reloads */
  }
}

/** Called when the API rejects our token, so the app can bounce to /login. */
type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler
}

// --- query strings ----------------------------------------------------------
export type QueryValue = string | number | boolean | undefined | null
export type QueryParams = Record<string, QueryValue | Array<QueryValue>>

/**
 * Build a query string the FastAPI backend understands. Arrays are repeated
 * (`?status=a&status=b`), and empty values are dropped so we never send
 * `?search=`.
 */
export function buildQuery(params: QueryParams = {}): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry !== undefined && entry !== null && entry !== '') {
          search.append(key, String(entry))
        }
      }
    } else {
      search.append(key, String(value))
    }
  }
  const queryString = search.toString()
  return queryString ? `?${queryString}` : ''
}

// --- the request --------------------------------------------------------------
interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  params?: QueryParams
  /** Set false for login, where a stale token must not be sent. */
  auth?: boolean
  signal?: AbortSignal
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, params, auth = true, signal } = options

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  // Abort on our own timeout, while still honouring a caller's signal.
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}${buildQuery(params)}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: combined,
    })
  } catch (error) {
    if (signal?.aborted) throw error // caller cancelled deliberately
    const timedOut =
      error instanceof DOMException && error.name === 'TimeoutError'
    throw new ApiError(
      timedOut
        ? 'The request timed out. The server may be starting up — please try again.'
        : 'Could not reach the server. Check that the backend is running.',
      0,
      timedOut ? 'timeout' : 'network_error',
    )
  }

  if (response.status === 204) return undefined as T

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401) {
      setToken(null)
      onUnauthorized?.()
    }
    throw new ApiError(
      payload?.detail ?? `Request failed with status ${response.status}`,
      response.status,
      payload?.code ?? 'error',
      payload?.errors ?? [],
      payload?.request_id,
    )
  }

  return payload as T
}

/** The only object in the app that knows how to talk to the backend. */
export const api = {
  get: <T>(path: string, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, { method: 'GET', params, signal }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => request<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}
