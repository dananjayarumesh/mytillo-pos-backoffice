import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { NConfigProvider, NMessageProvider } from 'naive-ui'
import { defineComponent, h, nextTick } from 'vue'
import AdminTenantsView from '@/views/admin/AdminTenantsView.vue'
import { jsonResponse, mockApi } from './helpers'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const row = {
  id: 't1',
  name: 'Test Comp',
  business_type: 'electronics',
  feature_overrides: {},
  features: [],
  owner_email: 'owner@test.lk',
  status: 'trial',
  effective_status: 'trial',
  trial_ends_at: '2027-01-01T00:00:00Z',
  paid_until: null,
  email_verified_at: '2026-12-01T00:00:00Z',
  max_stores: 1,
  max_devices: 1,
  max_staff: 1,
  usage: { stores: 1, devices: 0, staff: 0, last_sale_at: null },
  created_at: '2026-12-01T00:00:00Z',
}

const buttons = (label: string) =>
  [...document.body.querySelectorAll('button')].filter((b) => b.textContent?.trim() === label)

describe('AdminTenantsView: delete', () => {
  it('only deletes after the business name is typed exactly', async () => {
    let listed = [row]
    const { calls } = mockApi({
      'GET /admin/tenants': () =>
        jsonResponse(200, { data: listed, meta: { next_cursor: null, prev_cursor: null } }),
      'GET /business-types': () => jsonResponse(200, { data: { business_types: [], features: [] } }),
      'DELETE /admin/tenants/t1': () => {
        listed = []
        return new Response(null, { status: 204 })
      },
    })
    const wrapper = mount(
      defineComponent(() => () =>
        h(NConfigProvider, null, () => h(NMessageProvider, null, () => h(AdminTenantsView))),
      ),
      { attachTo: document.body, global: { stubs: { PageHeader: true, CursorPager: true } } },
    )
    await flushPromises()

    buttons('Delete')[0]!.click()
    await nextTick()
    const confirm = buttons('Delete permanently')[0]!
    expect(document.body.textContent).toContain('There is no undo.')
    expect(confirm.disabled).toBe(true)

    const input = document.body.querySelector<HTMLInputElement>('input[placeholder="Test Comp"]')!
    input.value = 'test comp'
    input.dispatchEvent(new Event('input'))
    await nextTick()
    expect(confirm.disabled).toBe(true)

    input.value = 'Test Comp'
    input.dispatchEvent(new Event('input'))
    await nextTick()
    expect(confirm.disabled).toBe(false)
    confirm.click()
    await flushPromises()

    const del = calls.find((c) => c.method === 'DELETE')!
    expect(del.path).toBe('/admin/tenants/t1')
    expect(JSON.parse(String(del.init.body))).toEqual({ confirm_name: 'Test Comp' })
    expect(calls.filter((c) => c.path === '/admin/tenants')).toHaveLength(2)
    wrapper.unmount()
  })
})
