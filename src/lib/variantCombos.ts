import type { ItemOption } from '@/api/endpoints'

/** One variant the new-item form will create, from a combination of option values. */
export interface VariantCombo {
  /** Stable key for the combination, so typed prices survive edits to other options. */
  key: string
  /** "Large / Red", the same name the API gives generated variants. */
  name: string
  option_values: Record<string, string>
}

/**
 * Every combination of the options' values, in the order the API generates them.
 * Options without a name or values are ignored; duplicate values count once.
 */
export function variantCombos(options: ItemOption[]): VariantCombo[] {
  const used = options
    .map((o) => ({ name: o.name.trim(), values: [...new Set(o.values.map((v) => v.trim()))] }))
    .map((o) => ({ ...o, values: o.values.filter((v) => v !== '') }))
    .filter((o) => o.name !== '' && o.values.length > 0)
  if (used.length === 0) return []

  let combos: Record<string, string>[] = [{}]
  for (const option of used) {
    combos = combos.flatMap((combo) => option.values.map((v) => ({ ...combo, [option.name]: v })))
  }

  return combos.map((option_values) => {
    const values = Object.values(option_values)
    return { key: values.join('\u0000'), name: values.join(' / '), option_values }
  })
}
