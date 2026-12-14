import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { NConfigProvider, NDialogProvider, NMessageProvider } from 'naive-ui'
import { defineComponent, h } from 'vue'
import { config } from '@/lib/config'
import { useAuthStore } from '@/stores/auth'
import DevicesView from '@/views/business/DevicesView.vue'
import { jsonResponse, mockApi, tenant, user } from './helpers'

afterEach(() => vi.unstubAllGlobals())

describe('DevicesView', () => {
  it('offers the till app download in Pair a device', async () => {
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.user = user() as never
    auth.tenant = tenant({ usage: { stores: 1, devices: 0, staff: 0 } }) as never
    auth.stores = [{ id: 's1', name: 'Main store' }] as never
    mockApi({
      'GET /devices': () =>
        jsonResponse(200, { data: [], meta: { next_cursor: null, prev_cursor: null } }),
      'GET /tenant': () => jsonResponse(200, { data: tenant({ usage: { stores: 1, devices: 0, staff: 0 } }) }),
    })

    const wrapper = mount(
      defineComponent(() => () =>
        h(NConfigProvider, null, () =>
          h(NMessageProvider, null, () => h(NDialogProvider, null, () => h(DevicesView))),
        ),
      ),
      { attachTo: document.body },
    )
    await flushPromises()

    const pair = wrapper.findAll('button').find((b) => b.text() === 'Pair a device')
    expect(pair).toBeTruthy()
    await pair!.trigger('click')
    await flushPromises()

    const link = document.body.querySelector<HTMLAnchorElement>('[data-test="till-download"]')
    expect(link?.getAttribute('href')).toBe(config.tillDownloadUrl)
    expect(link?.hasAttribute('download')).toBe(true)
    expect(config.tillDownloadUrl).toMatch(/mytillo-Setup\.exe$/)
    wrapper.unmount()
  })
})
