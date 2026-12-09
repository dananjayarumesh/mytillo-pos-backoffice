import { describe, expect, it } from 'vitest'
import { itemNameExample } from '@/lib/businessTypes'

describe('itemNameExample', () => {
  it('matches the business type', () => {
    expect(itemNameExample('restaurant')).toBe('e.g. Chicken Pizza')
    expect(itemNameExample('electronics')).toBe('e.g. Logitech M185 Wireless Mouse')
  })

  it('falls back to the general example', () => {
    expect(itemNameExample(undefined)).toBe('e.g. Product name')
    expect(itemNameExample('unknown')).toBe('e.g. Product name')
  })
})
