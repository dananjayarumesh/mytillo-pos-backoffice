import { describe, expect, it } from 'vitest'
import { variantCombos } from '@/lib/variantCombos'

describe('variantCombos', () => {
  it('lists one row per value for a single option', () => {
    expect(variantCombos([{ name: 'Size', values: ['Small', 'Large'] }]).map((c) => c.name)).toEqual([
      'Small',
      'Large',
    ])
  })

  it('combines two options in the API order with its naming', () => {
    const combos = variantCombos([
      { name: 'Size', values: ['S', 'M'] },
      { name: 'Colour', values: ['Red', 'Blue'] },
    ])
    expect(combos.map((c) => c.name)).toEqual(['S / Red', 'S / Blue', 'M / Red', 'M / Blue'])
    expect(combos[1]!.option_values).toEqual({ Size: 'S', Colour: 'Blue' })
  })

  it('ignores options without a name or values, and duplicate or blank values', () => {
    expect(variantCombos([{ name: 'Size', values: [] }])).toEqual([])
    const combos = variantCombos([
      { name: 'Size', values: ['S', 'S', ' '] },
      { name: '', values: ['Red'] },
      { name: 'Colour', values: [] },
    ])
    expect(combos.map((c) => c.name)).toEqual(['S'])
  })

  it('keeps a stable key for a combination when other values are added', () => {
    const before = variantCombos([{ name: 'Size', values: ['S'] }])
    const after = variantCombos([{ name: 'Size', values: ['XS', 'S'] }])
    expect(after.find((c) => c.name === 'S')!.key).toBe(before[0]!.key)
  })
})
