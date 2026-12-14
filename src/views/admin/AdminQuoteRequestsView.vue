<script setup lang="ts">
import { h, onMounted, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import { NCard, NDataTable, NInput, NSelect, NTag, type DataTableColumns } from 'naive-ui'
import { adminQuoteRequestsApi } from '@/api/endpoints'
import type { BusinessType, QuoteRequest, QuoteRequestStatus } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { businessTypeLabel } from '@/lib/businessTypes'
import { formatDateTime } from '@/lib/dates'
import { notifyError, notifySuccess } from '@/ui/feedback'

// "Get a quote" requests from the landing site's Growth and Multi-store plans (API #82).
const STATUS_OPTIONS = [
  { label: 'New', value: 'new' },
  { label: 'Contacted', value: 'contacted' },
  { label: 'Closed', value: 'closed' },
]
const PLAN_LABEL: Record<QuoteRequest['plan'], string> = {
  growth: 'Growth',
  'multi-store': 'Multi-store',
  'multi-outlet': 'Multi-outlet',
}
const PRODUCT_OPTIONS = [
  { label: 'Shops', value: 'retail' },
  { label: 'Restaurants (resto)', value: 'resto' },
]
const RESTO_TYPES: Record<string, string> = {
  restaurant: 'Restaurant',
  cafe: 'Café',
  bakery: 'Bakery',
  bar: 'Bar or pub',
}
const typeLabel = (row: QuoteRequest) =>
  row.business_type
    ? row.product === 'resto'
      ? (RESTO_TYPES[row.business_type] ?? row.business_type)
      : businessTypeLabel(row.business_type as BusinessType)
    : null
const LANG_LABEL: Record<QuoteRequest['lang'], string> = { en: 'English', si: 'Sinhala', ta: 'Tamil' }

const search = ref('')
const q = refDebounced(search, 300)
const status = ref<QuoteRequestStatus | null>('new')
const product = ref<QuoteRequest['product'] | null>(null)
const list = useCursorList<QuoteRequest>(adminQuoteRequestsApi.list, () => ({
  q: q.value,
  status: status.value,
  product: product.value,
}))
onMounted(() => list.load())

async function setStatus(row: QuoteRequest, value: QuoteRequestStatus): Promise<void> {
  try {
    await adminQuoteRequestsApi.setStatus(row.id, value)
    notifySuccess(`${row.business_name}: marked ${value}`)
    await list.reload()
  } catch (e) {
    notifyError(e)
  }
}

const columns: DataTableColumns<QuoteRequest> = [
  { title: 'Received', key: 'created_at', render: (row) => formatDateTime(row.created_at) },
  {
    title: 'Business',
    key: 'business_name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.business_name),
        h(
          'div',
          { class: 'muted', style: 'font-size: 12px' },
          [row.name, typeLabel(row)]
            .filter(Boolean)
            .join(' · '),
        ),
      ]),
  },
  {
    title: 'Plan',
    key: 'plan',
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.product === 'resto' ? 'warning' : 'default' },
        () => `${row.product === 'resto' ? 'resto ' : ''}${PLAN_LABEL[row.plan]}`,
      ),
  },
  {
    title: 'Contact',
    key: 'phone',
    render: (row) =>
      h('div', [
        h('a', { href: `tel:${row.phone.replace(/\s+/g, '')}` }, row.phone),
        row.email
          ? h('div', { style: 'font-size: 12px' }, [h('a', { href: `mailto:${row.email}` }, row.email)])
          : null,
      ]),
  },
  {
    title: 'Message',
    key: 'message',
    ellipsis: { tooltip: true },
    render: (row) => row.message ?? '',
  },
  { title: 'Language', key: 'lang', render: (row) => LANG_LABEL[row.lang] },
  {
    title: 'Status',
    key: 'status',
    width: 150,
    render: (row) =>
      h(NSelect, {
        size: 'small',
        value: row.status,
        options: STATUS_OPTIONS,
        'onUpdate:value': (value: QuoteRequestStatus) => setStatus(row, value),
      }),
  },
]
</script>

<template>
  <PageHeader
    title="Quote requests"
    subtitle="Growth, Multi-store and resto Multi-outlet enquiries from the website. Call them, then set the tenant's plan limits on Tenants."
  />

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by name, business, phone or email"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="STATUS_OPTIONS"
        clearable
        placeholder="Any status"
        style="width: 160px"
      />
      <NSelect
        v-model:value="product"
        :options="PRODUCT_OPTIONS"
        clearable
        placeholder="Shops and restaurants"
        style="width: 200px"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="1100"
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
