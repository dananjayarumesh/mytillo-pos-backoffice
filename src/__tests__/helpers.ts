import { vi } from 'vitest'

/** A fetch Response with a JSON body. */
export function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

/** Replaces global fetch with a mock that answers by "METHOD /path" (path after /v1). */
export function mockApi(routes: Record<string, (init: RequestInit) => Response>) {
  const calls: { method: string; path: string; init: RequestInit }[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const method = (init.method ?? 'GET').toUpperCase()
    const path = url.pathname.replace(/^\/v1/, '')
    calls.push({ method, path, init })
    const handler = routes[`${method} ${path}`]
    if (!handler) {
      return jsonResponse(404, {
        error: { code: 'not_found', message: `No mock for ${method} ${path}`, fields: {} },
      })
    }
    return handler(init)
  })
  vi.stubGlobal('fetch', fetchMock)

  return { calls, fetchMock }
}

export const tenant = (overrides: Record<string, unknown> = {}) => ({
  id: 't1',
  name: 'Lanka Mart',
  business_type: 'supermarket',
  features: ['weighed_goods'],
  owner_email: 'owner@lankamart.lk',
  status: 'active',
  effective_status: 'active',
  trial_ends_at: null,
  paid_until: null,
  email_verified_at: '2026-12-01T00:00:00Z',
  max_stores: 1,
  max_devices: 2,
  max_staff: null,
  settings: {},
  ...overrides,
})

export const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'u1',
  name: 'Nimal Perera',
  email: 'owner@lankamart.lk',
  role: 'owner',
  is_active: true,
  has_pin: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...overrides,
})
