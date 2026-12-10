import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import RecipeEditor from '@/components/RecipeEditor.vue'
import type { Recipe } from '@/api/types'
import { mockApi } from './helpers'

afterEach(() => vi.unstubAllGlobals())

const recipe = (): Recipe => ({
  name: 'Regular',
  price_cents: 120000,
  food_cost_cents: 31600,
  missing_cost: false,
  food_cost_bps: 2633,
  lines: [
    {
      ingredient_variant_id: 'rice',
      ingredient_item_id: 'i-rice',
      name: 'Rice',
      base_unit: 'kg',
      is_deleted: false,
      quantity: '0.250',
      unit_cost_cents: 40000,
      cost_cents: 10000,
    },
    {
      ingredient_variant_id: 'chicken',
      ingredient_item_id: 'i-chicken',
      name: 'Chicken',
      base_unit: 'kg',
      is_deleted: false,
      quantity: '0.120',
      unit_cost_cents: 180000,
      cost_cents: 21600,
    },
  ],
})

describe('RecipeEditor', () => {
  it('shows the live food cost and saves changed quantities', async () => {
    mockApi({})
    const wrapper = mount(RecipeEditor, { props: { recipe: recipe(), priceCents: 120000 } })
    await flushPromises()

    expect(wrapper.text()).toContain('Rs 316.00')
    expect(wrapper.text()).toContain('26.3%')
    // Nothing changed yet: saving is off.
    const save = wrapper.findAll('button').find((b) => b.text() === 'Save recipe')!
    expect(save.attributes('disabled')).toBeDefined()

    // 0.12 → 0.2 kg of chicken: 360 + 100 = Rs 460, 38.3% (high).
    const qty = wrapper.findAll('input').filter((i) => i.attributes('placeholder') === 'Qty')
    await qty[1]!.setValue('0.2')
    await qty[1]!.trigger('blur')
    await flushPromises()
    expect(wrapper.text()).toContain('Rs 460.00')
    expect(wrapper.find('.recipe__high').text()).toContain('38.3%')

    await save.trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual([
      { ingredient_variant_id: 'rice', quantity: '0.250' },
      { ingredient_variant_id: 'chicken', quantity: '0.200' },
    ])
  })

  it('removing every line saves an empty recipe', async () => {
    mockApi({})
    const wrapper = mount(RecipeEditor, { props: { recipe: recipe(), priceCents: 120000 } })
    await flushPromises()
    for (let i = 0; i < 2; i++) {
      await wrapper.findAll('button').find((b) => b.text() === 'Remove')!.trigger('click')
    }
    expect(wrapper.text()).toContain('No recipe')
    await wrapper.findAll('button').find((b) => b.text() === 'Save recipe')!.trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual([])
  })
})
