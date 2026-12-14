import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import SignupView from '@/views/auth/SignupView.vue'
import { jsonResponse, mockApi } from './helpers'

afterEach(() => vi.unstubAllGlobals())

function router() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/signup', name: 'signup', component: SignupView },
      { path: '/login', name: 'login', component: { template: '<div />' } },
    ],
  })
}

describe('SignupView', () => {
  it('requires a business type and sends it with the signup', async () => {
    const { calls } = mockApi({
      'GET /business-types': () =>
        jsonResponse(200, {
          data: {
            business_types: [
              { key: 'supermarket', label: 'Supermarket / grocery' },
              { key: 'clothing', label: 'Clothing / fashion' },
              { key: 'electronics', label: 'Computer / electronics' },
              { key: 'general', label: 'General retail', signup: true },
              { key: 'restaurant', label: 'Restaurant / café', signup: false },
            ],
            features: [],
          },
        }),
      'POST /signup': () =>
        jsonResponse(201, {
          data: { tenant_id: 't', trial_ends_at: '2026-12-31T00:00:00Z', message: 'ok' },
        }),
    })
    const r = router()
    await r.push('/signup')
    const wrapper = mount(SignupView, { global: { plugins: [createPinia(), r] } })
    await flushPromises()

    // Restaurants are pointed to mytillo resto instead of being offered here.
    expect(wrapper.find('[data-type="restaurant"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="resto-hint"] a').attributes('href')).toBe(
      'https://mytillo.lk/restaurants',
    )

    const text = wrapper.findAll('input:not([type="radio"])')
    await text[0]!.setValue('Fashion Hub')
    await text[1]!.setValue('Nimal')
    await text[2]!.setValue('nimal@fashion.lk')
    await text[3]!.setValue('secret-pass-1')

    const submit = wrapper.find('button[type="submit"]')
    expect(submit.attributes('disabled')).toBeDefined()

    await wrapper.find('[data-type="clothing"] input[type="radio"]').setValue(true)
    expect(submit.attributes('disabled')).toBeUndefined()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const body = JSON.parse(String(calls.find((c) => c.path === '/signup')?.init.body))
    expect(body).toMatchObject({ business_name: 'Fashion Hub', business_type: 'clothing' })
    expect(wrapper.text()).toContain('Check your email')
  })
})
