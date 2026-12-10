import { describe, expect, it } from 'vitest'
import type { StockPrice } from '@/api/types'
import { deliveryPrice, oldPricesByVariant, pricesApply } from '@/lib/stockPrices'

const row = (variant_id: string, price_cents: number, quantity: string, current = false): StockPrice => ({
  store_id: 's1',
  store: 'Main',
  variant_id,
  price_cents,
  quantity,
  current,
  received_at: null,
})

describe('stock prices', () => {
  it('applies to unit items without serials when the feature is on', () => {
    expect(pricesApply(true, { unit_type: 'each', tracks_serials: false })).toBe(true)
    expect(pricesApply(false, { unit_type: 'each', tracks_serials: false })).toBe(false)
    expect(pricesApply(true, { unit_type: 'weight', tracks_serials: false })).toBe(false)
    expect(pricesApply(true, { unit_type: 'each', tracks_serials: true })).toBe(false)
    expect(pricesApply(true, null)).toBe(false)
  })

  it('sends a delivery price only when it changes', () => {
    expect(deliveryPrice(15000, 15000, 'keep')).toEqual({})
    expect(deliveryPrice(15000, null, 'keep')).toEqual({})
    expect(deliveryPrice(null, 17000, 'keep')).toEqual({})
    expect(deliveryPrice(15000, 17000, 'keep')).toEqual({ price_cents: 17000, old_stock: 'keep' })
    expect(deliveryPrice(15000, 17000, 'reprice')).toEqual({
      price_cents: 17000,
      old_stock: 'reprice',
    })
  })

  it('lists old prices still held per variant, once each, lowest first', () => {
    const map = oldPricesByVariant([
      row('a', 17000, '72.000', true),
      row('a', 15000, '30.000'),
      row('a', 12000, '2.000'),
      { ...row('a', 15000, '4.000'), store_id: 's2' },
      row('b', 9000, '0.000'),
      row('b', 10000, '5.000', true),
    ])
    expect(map.get('a')).toEqual([12000, 15000])
    expect(map.has('b')).toBe(false)
  })
})

describe('stock totals', () => {
  it('adds quantities exactly and groups them by variant', async () => {
    const { stockByVariant, sumQuantities } = await import('@/lib/stockPrices')
    expect(sumQuantities(['10.000', '10.000', '10.000'])).toBe('30.000')
    expect(sumQuantities(['0.100', '0.200'])).toBe('0.300')
    expect(sumQuantities([])).toBe('0.000')
    expect(
      stockByVariant([
        { variant_id: 'a', quantity: '14.000' },
        { variant_id: 'a', quantity: '6.000' },
        { variant_id: 'b', quantity: '-2.000' },
      ]),
    ).toEqual(
      new Map([
        ['a', '20.000'],
        ['b', '-2.000'],
      ]),
    )
  })
})
