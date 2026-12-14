import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { NConfigProvider, NMessageProvider } from 'naive-ui'
import { defineComponent, h } from 'vue'
import AdminQuoteRequestsView from '@/views/admin/AdminQuoteRequestsView.vue'
import { jsonResponse, mockApi } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const quote = {
  id: 'q1',
  plan: 'growth',
  name: 'Nimal Perera',
  business_name: 'Lanka Mart',
  phone: '+94 77 123 4567',
  email: 'nimal@lankamart.lk',
  business_type: 'supermarket',
  stores: 1,
  tills: 4,
  message: 'Two counters',
  lang: 'si',
  status: 'new',
  created_at: '2026-12-14T04:00:00Z',
  updated_at: '2026-12-14T04:00:00Z',
}

describe('AdminQuoteRequestsView', () => {
  it('lists new requests from the website', async () => {
    const { fetchMock } = mockApi({
      'GET /admin/quote-requests': () =>
        jsonResponse(200, { data: [quote], meta: { next_cursor: null, prev_cursor: null } }),
    })
    const wrapper = mount(
      defineComponent(() => () =>
        h(NConfigProvider, null, () => h(NMessageProvider, null, () => h(AdminQuoteRequestsView))),
      ),
      { global: { stubs: { PageHeader: true, CursorPager: true } } },
    )
    await flushPromises()

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('status=new')
    expect(wrapper.text()).toContain('Lanka Mart')
    expect(wrapper.text()).toContain('Growth')
    expect(wrapper.text()).toContain('+94 77 123 4567')
    expect(wrapper.text()).toContain('Sinhala')
  })
})
