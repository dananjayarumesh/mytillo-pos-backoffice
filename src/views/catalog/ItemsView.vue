<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import { NButton, NCard, NDataTable, NInput, NSelect, NTag, type DataTableColumns } from 'naive-ui'
import { api, listAll } from '@/api'
import { itemsApi } from '@/api/endpoints'
import type { Category, Item } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatMoney } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { notifyError } from '@/ui/feedback'

const auth = useAuthStore()
const router = useRouter()
const canManage = computed(() => auth.can('catalog.manage'))
// Restaurants don't use SKUs or barcodes on menu items.
const isRestaurant = computed(() => auth.tenant?.business_type === 'restaurant')
const weighedGoods = computed(() => auth.hasFeature('weighed_goods'))

const search = ref('')
const q = refDebounced(search, 300)
const categoryId = ref<string | null>(null)
const active = ref<string | null>(null)
const unitType = ref<string | null>(null)

const list = useCursorList<Item>(itemsApi.list, () => ({
  q: q.value,
  category_id: categoryId.value,
  is_active: active.value === null ? null : active.value === '1',
  unit_type: unitType.value,
  // Ingredients have their own page.
  kind: 'product',
}))

const categories = ref<Category[]>([])
const categoryOptions = computed(() =>
  categories.value.map((c) => ({ label: c.name, value: c.id })),
)

onMounted(async () => {
  try {
    categories.value = await listAll<Category>(api, '/categories')
  } catch (e) {
    notifyError(e)
  }
  await list.load()
})

function priceRange(item: Item): string {
  const prices = (item.variants ?? []).map((v) => v.price_cents)
  if (!prices.length) return '—'
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const suffix = item.unit_type === 'weight' ? ' / kg' : ''
  return (min === max ? formatMoney(min) : `${formatMoney(min)} – ${formatMoney(max)}`) + suffix
}

const columns = computed<DataTableColumns<Item>>(() => [
  {
    title: 'Item',
    key: 'name',
    render: (row) =>
      h('div', { class: 'item-cell' }, [
        row.image_url
          ? h('img', { src: row.image_url, alt: '', class: 'item-thumb' })
          : h('div', { class: 'item-thumb item-thumb--empty' }),
        h('div', [
          h(
            RouterLink,
            { to: { name: 'item-edit', params: { id: row.id } }, class: 'item-link' },
            () => row.name,
          ),
          h(
            'div',
            { class: 'muted item-sub' },
            (row.variants ?? []).length > 1
              ? `${row.variants?.length} variants`
              : isRestaurant.value
                ? ''
                : (row.variants?.[0]?.sku ?? ''),
          ),
        ]),
      ]),
  },
  { title: 'Category', key: 'category', render: (row) => row.category?.name ?? '—' },
  { title: 'Price', key: 'price', render: priceRange },
  // Only businesses with weighed goods sell by weight.
  ...(weighedGoods.value
    ? [
        {
          title: 'Sold by',
          key: 'unit_type',
          render: (row: Item) => (row.unit_type === 'weight' ? 'Weight (kg)' : 'Unit'),
        },
      ]
    : []),
  {
    title: 'Status',
    key: 'is_active',
    render: (row) =>
      h(
        NTag,
        { size: 'small', type: row.is_active ? 'success' : 'default', bordered: false },
        () => (row.is_active ? 'Active' : 'Inactive'),
      ),
  },
])
</script>

<template>
  <PageHeader
    title="Items"
    :subtitle="
      isRestaurant
        ? 'Menu items, their variants and prices.'
        : 'Products, their variants, prices and barcodes.'
    "
  >
    <template #actions>
      <RouterLink :to="{ name: 'items-import' }"><NButton>Import / export</NButton></RouterLink>
      <NButton v-if="canManage" type="primary" @click="router.push({ name: 'item-create' })"
        >Add item</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        :placeholder="isRestaurant ? 'Search by name' : 'Search by name, SKU or barcode'"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="categoryId"
        :options="categoryOptions"
        clearable
        filterable
        placeholder="All categories"
        style="width: 200px"
      />
      <NSelect
        v-model:value="active"
        :options="[
          { label: 'Active', value: '1' },
          { label: 'Inactive', value: '0' },
        ]"
        clearable
        placeholder="Any status"
        style="width: 150px"
      />
      <NSelect
        v-if="weighedGoods"
        v-model:value="unitType"
        :options="[
          { label: 'Sold by unit', value: 'each' },
          { label: 'Sold by weight', value: 'weight' },
        ]"
        clearable
        placeholder="Any unit"
        style="width: 160px"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :row-props="
        (row: Item) => ({
          style: 'cursor: pointer',
          onClick: (e: MouseEvent) =>
            (e.target as HTMLElement).closest('a') ||
            router.push({ name: 'item-edit', params: { id: row.id } }),
        })
      "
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

<style scoped>
:deep(.item-cell) {
  display: flex;
  align-items: center;
  gap: 12px;
}
:deep(.item-thumb) {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 6px;
  object-fit: cover;
}
:deep(.item-thumb--empty) {
  background: var(--surface-muted);
}
:deep(.item-link) {
  font-weight: 600;
  text-decoration: none;
}
:deep(.item-sub) {
  font-size: 12px;
}
</style>
