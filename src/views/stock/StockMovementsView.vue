<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NDataTable,
  NDatePicker,
  NSelect,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { stockApi } from '@/api/endpoints'
import type { StockMovement, StockReason } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDateTime } from '@/lib/dates'
import { formatMoney, formatQuantity } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'

const REASONS: Record<
  StockReason,
  { label: string; type: 'success' | 'info' | 'warning' | 'error' | 'default' }
> = {
  initial: { label: 'Opening stock', type: 'default' },
  receive: { label: 'Received', type: 'success' },
  adjustment: { label: 'Adjustment', type: 'info' },
  sale: { label: 'Sale', type: 'default' },
  return: { label: 'Return', type: 'info' },
  damage: { label: 'Damage', type: 'error' },
  correction: { label: 'Correction', type: 'warning' },
  stocktake: { label: 'Stocktake', type: 'warning' },
  transfer_out: { label: 'Transfer out', type: 'info' },
  transfer_in: { label: 'Transfer in', type: 'success' },
  recipe: { label: 'Used by sales', type: 'default' },
  recipe_return: { label: 'Back from a return', type: 'info' },
}

const auth = useAuthStore()
const router = useRouter()
const storeNames = computed(() => new Map(auth.stores.map((s) => [s.id, s.name])))

const storeId = ref<string | null>(null)
const reason = ref<StockReason | null>(null)
const range = ref<[number, number] | null>(null)

const list = useCursorList<StockMovement>(stockApi.movements, () => ({
  store_id: storeId.value,
  reason: reason.value,
  from: range.value ? new Date(range.value[0]).toISOString() : null,
  // End of the last chosen day.
  to: range.value ? new Date(range.value[1] + 86_399_999).toISOString() : null,
}))
onMounted(() => list.load())

const reasonOptions = Object.entries(REASONS).map(([value, r]) => ({ label: r.label, value }))

function signed(
  quantity: string,
  unit?: 'each' | 'weight' | null,
  baseUnit?: string | null,
): string {
  const text = formatQuantity(quantity.replace('-', ''), unit, baseUnit)
  return Number(quantity) < 0 ? `−${text}` : `+${text}`
}

const columns: DataTableColumns<StockMovement> = [
  { title: 'When', key: 'created_at', render: (row) => formatDateTime(row.created_at) },
  {
    title: 'Item',
    key: 'item',
    render: (row) => {
      const v = row.variant
      const name = v
        ? v.name && v.name !== v.item_name
          ? `${v.item_name} — ${v.name}`
          : (v.item_name ?? v.name)
        : row.variant_id
      return h('div', [
        h('div', { style: 'font-weight: 600' }, name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, v?.sku ?? ''),
      ])
    },
  },
  { title: 'Store', key: 'store_id', render: (row) => storeNames.value.get(row.store_id) ?? '—' },
  {
    title: 'Reason',
    key: 'reason',
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: REASONS[row.reason]?.type ?? 'default' },
        () => REASONS[row.reason]?.label ?? row.reason,
      ),
  },
  {
    title: 'Change',
    key: 'quantity_delta',
    align: 'right',
    render: (row) =>
      h(
        'span',
        {
          style: {
            color: Number(row.quantity_delta) < 0 ? '#dc2626' : '#16a34a',
            fontVariantNumeric: 'tabular-nums',
          },
        },
        signed(row.quantity_delta, row.variant?.unit_type, row.variant?.base_unit),
      ),
  },
  {
    title: 'After',
    key: 'quantity_after',
    align: 'right',
    render: (row) =>
      formatQuantity(row.quantity_after, row.variant?.unit_type, row.variant?.base_unit),
  },
  {
    title: 'Unit cost',
    key: 'unit_cost_cents',
    align: 'right',
    render: (row) => (row.unit_cost_cents === null ? '' : formatMoney(row.unit_cost_cents)),
  },
  { title: 'Note', key: 'note', ellipsis: { tooltip: true }, render: (row) => row.note ?? '' },
]
</script>

<template>
  <PageHeader
    title="Stock movement history"
    subtitle="Every change to stock, newest first. Movements can't be edited or deleted."
  >
    <template #actions
      ><NButton @click="router.push({ name: 'stock' })">Back to stock</NButton></template
    >
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <StoreSelect v-model="storeId" clearable placeholder="All stores" style="width: 200px" />
      <NSelect
        v-model:value="reason"
        :options="reasonOptions"
        clearable
        placeholder="Any reason"
        style="width: 180px"
      />
      <NDatePicker v-model:value="range" type="daterange" clearable style="width: 280px" />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="980"
    />
    <CursorPager
      :has-prev="!!list.prevCursor.value"
      :has-next="!!list.nextCursor.value"
      :loading="list.loading.value"
      @prev="list.prev"
      @next="list.next"
    />
  </NCard>
</template>
