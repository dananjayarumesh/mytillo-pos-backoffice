<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NCheckbox,
  NDataTable,
  NForm,
  NFormItem,
  NInputNumber,
  NInput,
  NModal,
  NSelect,
  NSpace,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { stockApi } from '@/api/endpoints'
import type { StockLevel } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatQuantity, roundQuantity } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const router = useRouter()
const canManage = computed(() => auth.can('stock.manage'))
const storeNames = computed(() => new Map(auth.stores.map((s) => [s.id, s.name])))

const search = ref('')
const q = refDebounced(search, 300)
const storeId = ref<string | null>(null)
const lowOnly = ref(false)
// Restaurants: menu items and ingredients share stock screens (ingredients feature).
const ingredients = computed(() => auth.hasFeature('ingredients'))
const kind = ref<'product' | 'ingredient' | null>(null)
const list = useCursorList<StockLevel>(stockApi.levels, () => ({
  q: q.value,
  store_id: storeId.value,
  low_stock: lowOnly.value || null,
  kind: kind.value,
}))
onMounted(() => list.load())

// ---- Low-stock threshold ----
const showThreshold = ref(false)
const editing = ref<StockLevel | null>(null)
const threshold = ref<number | null>(null)
const saving = ref(false)

function openThreshold(level: StockLevel): void {
  editing.value = level
  threshold.value = level.low_stock_threshold === null ? null : Number(level.low_stock_threshold)
  showThreshold.value = true
}

async function saveThreshold(): Promise<void> {
  if (!editing.value) return
  saving.value = true
  try {
    await stockApi.setThreshold({
      store_id: editing.value.store_id,
      variant_id: editing.value.variant_id,
      low_stock_threshold:
        threshold.value === null
          ? null
          : roundQuantity(
              threshold.value,
              editing.value.variant?.unit_type,
              editing.value.variant?.base_unit,
            ),
    })
    showThreshold.value = false
    notifySuccess('Threshold saved')
    await list.reload()
  } catch (e) {
    notifyError(e)
  } finally {
    saving.value = false
  }
}

function itemName(level: StockLevel): string {
  const v = level.variant
  if (!v) return level.variant_id
  return v.name && v.name !== v.item_name ? `${v.item_name} — ${v.name}` : (v.item_name ?? v.name)
}

const columns = computed<DataTableColumns<StockLevel>>(() => [
  {
    title: 'Item',
    key: 'item',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, itemName(row)),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.variant?.sku ?? ''),
      ]),
  },
  { title: 'Store', key: 'store_id', render: (row) => storeNames.value.get(row.store_id) ?? '—' },
  {
    title: 'In stock',
    key: 'quantity',
    align: 'right',
    render: (row) =>
      h(NSpace, { justify: 'end', size: 6, align: 'center' }, () => [
        row.is_low
          ? h(NTag, { size: 'small', type: 'warning', bordered: false }, () => 'Low')
          : null,
        Number(row.quantity) < 0
          ? h(NTag, { size: 'small', type: 'error', bordered: false }, () => 'Negative')
          : null,
        h(
          'span',
          { style: 'font-variant-numeric: tabular-nums' },
          formatQuantity(row.quantity, row.variant?.unit_type, row.variant?.base_unit),
        ),
      ]),
  },
  {
    title: 'Low-stock threshold',
    key: 'low_stock_threshold',
    align: 'right',
    render: (row) =>
      formatQuantity(row.low_stock_threshold, row.variant?.unit_type, row.variant?.base_unit),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: StockLevel) =>
            h(NButton, { size: 'small', onClick: () => openThreshold(row) }, () => 'Set threshold'),
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader
    title="Stock"
    subtitle="Current stock in each store. Sales, returns and adjustments update it automatically."
  >
    <template #actions>
      <NButton @click="router.push({ name: 'stock-movements' })">Movement history</NButton>
      <template v-if="canManage">
        <NButton @click="router.push({ name: 'stock-adjust' })">Adjust stock</NButton>
        <NButton type="primary" @click="router.push({ name: 'stock-receive' })"
          >Receive stock</NButton
        >
      </template>
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by item name or SKU"
        class="toolbar__search"
      />
      <StoreSelect v-model="storeId" clearable placeholder="All stores" style="width: 200px" />
      <NSelect
        v-if="ingredients"
        v-model:value="kind"
        :options="[
          { label: 'Menu items', value: 'product' },
          { label: 'Ingredients', value: 'ingredient' },
        ]"
        clearable
        placeholder="Menu items and ingredients"
        style="width: 230px"
      />
      <NCheckbox v-model:checked="lowOnly" style="align-self: center">Low stock only</NCheckbox>
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="760"
    />
    <CursorPager
      :has-prev="!!list.prevCursor.value"
      :has-next="!!list.nextCursor.value"
      :loading="list.loading.value"
      @prev="list.prev"
      @next="list.next"
    />
  </NCard>

  <NModal
    v-model:show="showThreshold"
    preset="card"
    title="Low-stock threshold"
    style="max-width: 420px"
  >
    <p style="margin-top: 0">
      {{ editing ? itemName(editing) : '' }} · {{ editing ? storeNames.get(editing.store_id) : '' }}
    </p>
    <NForm @submit.prevent="saveThreshold">
      <NFormItem
        label="Warn when stock is at or below"
        feedback="Leave empty for no warning. Low items appear on the dashboard and in the daily email."
      >
        <NInputNumber v-model:value="threshold" :min="0" clearable style="width: 100%" />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="showThreshold = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving">Save</NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>
