import type { BaseUnit } from '@/api/types'

/**
 * Ingredients and recipes (ingredients feature, API decision #80). Ingredients count stock in a
 * base unit and may be bought in packs; recipes use base units. Quantities are 3-decimal strings,
 * computed here in exact thousandths.
 */

export const BASE_UNITS: { value: BaseUnit; label: string }[] = [
  { value: 'kg', label: 'kg (kilograms)' },
  { value: 'g', label: 'g (grams)' },
  { value: 'l', label: 'L (litres)' },
  { value: 'ml', label: 'ml (millilitres)' },
  { value: 'pcs', label: 'pcs (pieces)' },
]

const SHORT: Record<BaseUnit, string> = { kg: 'kg', g: 'g', l: 'L', ml: 'ml', pcs: 'pcs' }

export function unitLabel(unit: BaseUnit | null | undefined): string {
  return unit ? SHORT[unit] : ''
}

function thousandths(value: string | number): number {
  return Math.round(Number(value) * 1000)
}

function fromThousandths(t: number): string {
  const sign = t < 0 ? '-' : ''
  const abs = Math.abs(t)
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`
}

/** "0.250", "kg" → "0.25 kg"; trailing zeros dropped, thousands separated. */
export function formatUnitQuantity(
  quantity: string | number | null | undefined,
  unit: BaseUnit | null | undefined,
): string {
  if (quantity === null || quantity === undefined || quantity === '') return '—'
  const text = Number(quantity).toLocaleString('en-US', { maximumFractionDigits: 3 })
  return unit ? `${text} ${unitLabel(unit)}` : text
}

/** Packs → base units, exactly: 3 bags × 25 kg = "75.000". */
export function packsToBase(packs: string | number, packSize: string | number): string {
  return fromThousandths(Math.round((thousandths(packs) * thousandths(packSize)) / 1000))
}

/** "Bag", "25.000", "kg" → "Bag (25 kg)". */
export function packLabel(
  name: string | null | undefined,
  size: string | null | undefined,
  unit: BaseUnit | null | undefined,
): string {
  if (!name || !size) return ''
  return `${name} (${formatUnitQuantity(size, unit)})`
}

/** Cost of a quantity at a per-base-unit cost, rounded half-up (as the API). */
export function quantityCost(quantity: string | number, unitCostCents: number): number {
  return Math.floor((thousandths(quantity) * unitCostCents * 2 + 1000) / 2000)
}

/** A pack's cost to a per-base-unit cost, rounded half-up (as the API's deliveries). */
export function perBaseCost(packCostCents: number, packSize: string | number): number {
  const size = thousandths(packSize)
  return size > 0 ? Math.floor((packCostCents * 1000 * 2 + size) / (2 * size)) : 0
}

/** Basis points → "26.3%". */
export function formatFoodCost(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return '—'
  return `${(bps / 100).toFixed(1)}%`
}

/** Food cost of a price, in basis points rounded half-up; null without a price. */
export function foodCostBps(
  costCents: number,
  priceCents: number | null | undefined,
): number | null {
  if (!priceCents) return null
  return Math.floor((costCents * 10000 * 2 + priceCents) / (2 * priceCents))
}

/** Industry rule of thumb: dishes above ~35% food cost are worth a look. */
export function foodCostLevel(bps: number | null | undefined): 'ok' | 'high' | null {
  if (bps === null || bps === undefined) return null
  return bps > 3500 ? 'high' : 'ok'
}
