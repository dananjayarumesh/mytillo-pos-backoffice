import { describe, expect, it } from 'vitest'
import {
  foodCostBps,
  foodCostLevel,
  formatFoodCost,
  formatUnitQuantity,
  packLabel,
  packsToBase,
  perBaseCost,
  quantityCost,
} from '@/lib/ingredients'

describe('ingredients', () => {
  it('formats quantities with their unit', () => {
    expect(formatUnitQuantity('0.250', 'kg')).toBe('0.25 kg')
    expect(formatUnitQuantity('1500.000', 'g')).toBe('1,500 g')
    expect(formatUnitQuantity('-90.000', 'ml')).toBe('-90 ml')
    expect(formatUnitQuantity('2', 'l')).toBe('2 L')
    expect(formatUnitQuantity(null, 'kg')).toBe('—')
  })

  it('converts packs to base units exactly', () => {
    expect(packsToBase(3, '25.000')).toBe('75.000')
    expect(packsToBase('1.5', '0.750')).toBe('1.125')
    expect(packsToBase(0.1, 0.2)).toBe('0.020')
    expect(packLabel('Bag', '25.000', 'kg')).toBe('Bag (25 kg)')
    expect(packLabel(null, '25.000', 'kg')).toBe('')
  })

  it('costs like the API (half-up)', () => {
    // 0.25 kg at Rs 400/kg, 0.125 kg at Rs 1,800/kg, 30 g at Rs 4.50/g.
    expect(quantityCost('0.250', 40000)).toBe(10000)
    expect(quantityCost('0.125', 180000)).toBe(22500)
    expect(quantityCost('30', 450)).toBe(13500)
    expect(quantityCost('0.005', 100)).toBe(1) // 0.5 → 1
    // Rs 11,000 a 25 kg bag → Rs 440/kg; Rs 1,000 for 3 → 33,333.33 → 33,333.
    expect(perBaseCost(1100000, '25.000')).toBe(44000)
    expect(perBaseCost(100000, '3')).toBe(33333)
  })

  it('shows food cost as a percentage of the price', () => {
    expect(foodCostBps(31600, 120000)).toBe(2633)
    expect(foodCostBps(100, 0)).toBeNull()
    expect(formatFoodCost(2633)).toBe('26.3%')
    expect(formatFoodCost(null)).toBe('—')
    expect(foodCostLevel(3600)).toBe('high')
    expect(foodCostLevel(2633)).toBe('ok')
  })
})
