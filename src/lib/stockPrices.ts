import type { OldStockChoice, StockPrice } from '@/api/types'

/**
 * Old stock at old prices (multi_price feature): items that track stock, sell in units and
 * have no serial numbers can hold stock at more than one price.
 */
export function pricesApply(
  hasFeature: boolean,
  item: { unit_type?: string | null; tracks_serials?: boolean | null } | null | undefined,
): boolean {
  return hasFeature && !!item && item.unit_type !== 'weight' && !item.tracks_serials
}

/**
 * The fields a delivery line sends for its selling price: nothing when it is the current price,
 * otherwise the new price and what happens to the stock already held.
 */
export function deliveryPrice(
  current: number | null | undefined,
  entered: number | null,
  oldStock: OldStockChoice,
): { price_cents?: number; old_stock?: OldStockChoice } {
  if (entered === null || current == null || entered === current) return {}
  return { price_cents: entered, old_stock: oldStock }
}

/** Old prices still held per variant, across the stores listed: variant id → prices. */
export function oldPricesByVariant(rows: StockPrice[]): Map<string, number[]> {
  const map = new Map<string, number[]>()
  for (const r of rows) {
    if (r.current || Number(r.quantity) <= 0) continue
    const prices = map.get(r.variant_id) ?? []
    if (!prices.includes(r.price_cents)) prices.push(r.price_cents)
    map.set(r.variant_id, prices.sort((a, b) => a - b))
  }
  return map
}

/** Adds 3-decimal quantity strings exactly (in thousandths), returning a 3-decimal string. */
export function sumQuantities(quantities: (string | number)[]): string {
  const milli = quantities.reduce<number>((sum, q) => sum + Math.round(Number(q) * 1000), 0)
  return (milli / 1000).toFixed(3)
}

/** Stock per variant across the stores listed: variant id → total quantity. */
export function stockByVariant(
  levels: { variant_id: string; quantity: string }[],
): Map<string, string> {
  const grouped = new Map<string, string[]>()
  for (const l of levels) grouped.set(l.variant_id, [...(grouped.get(l.variant_id) ?? []), l.quantity])
  return new Map([...grouped].map(([id, qs]) => [id, sumQuantities(qs)]))
}
