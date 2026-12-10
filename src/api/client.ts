/**
 * Thin fetch wrapper for the mytillo API (see ../mytillo-pos-api README).
 *
 * - Errors come back as `{ error: { code, message, fields } }` and are thrown as ApiError.
 * - Writes carry an Idempotency-Key, so retrying a timed-out request can't apply it twice.
 * - A 401 on an authenticated request calls `onUnauthorized` (the session has expired).
 */

export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: FieldErrors = {},
    public readonly requestId: string | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }

  get isValidation(): boolean {
    return this.status === 422
  }
}

export type Query = Record<string, string | number | boolean | null | undefined>

export interface RequestOptions {
  query?: Query
  body?: unknown
  signal?: AbortSignal
  /** Override the generated Idempotency-Key (writes only). */
  idempotencyKey?: string
}

export interface ApiClientOptions {
  baseUrl: string
  getToken: () => string | null
  onUnauthorized?: () => void
}

export interface ApiClient {
  get<T>(path: string, options?: RequestOptions): Promise<T>
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>
  delete<T = void>(path: string, options?: RequestOptions): Promise<T>
  /** Fetches a file (CSV, PDF) and returns it as a Blob with its filename. */
  download(path: string, options?: RequestOptions): Promise<{ blob: Blob; filename: string | null }>
  /** POSTs a JSON body and returns the response file (e.g. a rendered PDF). */
  postForBlob(path: string, body: unknown, options?: RequestOptions): Promise<Blob>
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const url = new URL(baseUrl.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, ''))

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value))
    }
  }

  return url.toString()
}

function newIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

async function toApiError(response: Response): Promise<ApiError> {
  const requestId = response.headers.get('X-Request-Id')
  let payload: unknown = null

  try {
    payload = await response.json()
  } catch {
    // Not JSON (e.g. a proxy error page).
  }

  const error = (payload as { error?: { code?: string; message?: string; fields?: FieldErrors } })
    ?.error

  return new ApiError(
    response.status,
    error?.code ?? 'http_error',
    error?.message ?? `Request failed (${response.status}).`,
    error?.fields ?? {},
    requestId,
  )
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  async function send(method: string, path: string, opts: RequestOptions = {}): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    const token = options.getToken()
    let body: BodyInit | undefined

    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    if (opts.body instanceof FormData) {
      body = opts.body
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }

    if (WRITE_METHODS.has(method)) {
      headers['Idempotency-Key'] = opts.idempotencyKey ?? newIdempotencyKey()
    }

    let response: Response
    try {
      response = await fetch(buildUrl(options.baseUrl, path, opts.query), {
        method,
        headers,
        body,
        signal: opts.signal,
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        throw e
      }
      throw new ApiError(0, 'network_error', 'Cannot reach the server. Check your connection.')
    }

    if (!response.ok) {
      const error = await toApiError(response)
      if (response.status === 401 && token) {
        options.onUnauthorized?.()
      }
      throw error
    }

    return response
  }

  async function json<T>(method: string, path: string, opts?: RequestOptions): Promise<T> {
    const response = await send(method, path, opts)

    return (response.status === 204 ? undefined : await response.json()) as T
  }

  return {
    get: (path, opts) => json('GET', path, opts),
    post: (path, body, opts) => json('POST', path, { ...opts, body }),
    patch: (path, body, opts) => json('PATCH', path, { ...opts, body }),
    put: (path, body, opts) => json('PUT', path, { ...opts, body }),
    delete: (path, opts) => json('DELETE', path, opts),
    async postForBlob(path, body, opts) {
      const response = await send('POST', path, { ...opts, body })
      return response.blob()
    },
    async download(path, opts) {
      const response = await send('GET', path, opts)
      const disposition = response.headers.get('Content-Disposition') ?? ''
      const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)

      return {
        blob: await response.blob(),
        filename: match?.[1] ? decodeURIComponent(match[1]) : null,
      }
    },
  }
}
