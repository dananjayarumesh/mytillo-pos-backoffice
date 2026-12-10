<script setup lang="ts">
import { ref } from 'vue'
import { NSelect, type SelectOption } from 'naive-ui'
import { useDebounceFn } from '@vueuse/core'
import { itemsApi } from '@/api/endpoints'
import type { BaseUnit, ItemKind, UnitType } from '@/api/types'
import { notifyError } from '@/ui/feedback'

export interface PickedVariant {
  id: string
  label: string
  sku: string
  unitType: UnitType
  costCents: number | null
  /** Units need a serial number each. */
  tracksSerials: boolean
  /** Stock comes in batches with expiry dates. */
  tracksExpiry: boolean
  priceCents: number
  taxRateIds: string[]
  warrantyMonths: number | null
  /** Ingredients: stock unit and purchase pack. */
  baseUnit: BaseUnit | null
  packName: string | null
  packSize: string | null
}

/** Searches the catalog (name, SKU or barcode) and picks one variant. */
const props = defineProps<{
  placeholder?: string
  disabled?: boolean
  /** Label for a variant already chosen (e.g. when editing), shown until the user searches. */
  initialLabel?: string | null
  /** Only products (sold) or only ingredients; both when unset. */
  kind?: ItemKind
}>()
const model = defineModel<string | null>({ default: null })
const emit = defineEmits<{ pick: [variant: PickedVariant | null] }>()

const options = ref<SelectOption[]>(
  model.value && props.initialLabel ? [{ label: props.initialLabel, value: model.value }] : [],
)
const loading = ref(false)
const picked = new Map<string, PickedVariant>()

let requestSeq = 0

async function load(query: string): Promise<void> {
  const seq = ++requestSeq
  loading.value = true
  try {
    const q = query.trim()
    const kind = props.kind ? { kind: props.kind } : {}
    const page = await itemsApi.list(q ? { q, limit: 20, ...kind } : { limit: 20, ...kind })
    if (seq !== requestSeq) return // a newer search has started
    const current = options.value.find((o) => o.value === model.value)
    const found: SelectOption[] = page.data.flatMap((item) =>
      (item.variants ?? []).map((v) => {
        const label = v.name && v.name !== item.name ? `${item.name} — ${v.name}` : item.name
        picked.set(v.id, {
          id: v.id,
          label,
          sku: v.sku,
          unitType: item.unit_type,
          costCents: v.cost_cents,
          tracksSerials: item.tracks_serials ?? false,
          tracksExpiry: item.tracks_expiry ?? false,
          priceCents: v.price_cents,
          taxRateIds: item.tax_rate_ids ?? [],
          warrantyMonths: item.warranty_months ?? null,
          baseUnit: item.base_unit ?? null,
          packName: item.pack_name ?? null,
          packSize: item.pack_size ?? null,
        })
        const unit = item.base_unit ? ` (${item.base_unit === 'l' ? 'L' : item.base_unit})` : ''
        return { label: `${label}${unit} · ${v.sku}`, value: v.id }
      }),
    )
    // Keep the chosen variant's label even when it isn't in this page of results.
    options.value =
      current && !found.some((o) => o.value === current.value) ? [current, ...found] : found
  } catch (e) {
    if (seq === requestSeq) notifyError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

/** Typing searches; clearing the text goes back to the first items. */
const search = useDebounceFn(load, 250)

/** Opening the list shows the first items, so it's never an empty "No Data" box. */
let loadedDefault = false
function onShow(show: boolean): void {
  if (show && !loadedDefault) {
    loadedDefault = true
    void load('')
  }
}

function onUpdate(value: string | null): void {
  model.value = value
  emit('pick', value ? (picked.get(value) ?? null) : null)
}
</script>

<template>
  <NSelect
    :value="model"
    :options="options"
    :loading="loading"
    :disabled="disabled"
    :placeholder="placeholder ?? 'Search items by name, SKU or barcode'"
    filterable
    remote
    clearable
    @search="search"
    @update:show="onShow"
    @update:value="onUpdate"
  />
</template>
