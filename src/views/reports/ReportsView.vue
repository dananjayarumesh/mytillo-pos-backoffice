<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NDatePicker,
  NEmpty,
  NSelect,
  NTab,
  NTabs,
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { anyReportApi, type ReportFilters } from '@/api/endpoints'
import type { FeatureKey, Report, ReportName, User } from '@/api/types'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { addDays, todayInColombo } from '@/lib/dates'
import { formatFoodCost } from '@/lib/ingredients'
import { formatMoney, formatRate } from '@/lib/money'
import { saveBlob } from '@/lib/download'
import { useAuthStore } from '@/stores/auth'
import { errorMessage, notifyError } from '@/ui/feedback'

interface ReportInfo {
  name: ReportName
  label: string
  description: string
  /** Current-stock reports ignore dates and staff. */
  snapshot?: boolean
  byUser?: boolean
  /** Only for businesses with this feature. */
  feature?: FeatureKey
}

const REPORTS: ReportInfo[] = [
  {
    name: 'sales-summary',
    label: 'Sales summary',
    description: 'Daily sales, discounts, tax, refunds and net.',
    byUser: true,
  },
  {
    name: 'sales-by-item',
    label: 'By item',
    description: 'Quantity and sales per item, with returns.',
    byUser: true,
  },
  {
    name: 'sales-by-category',
    label: 'By category',
    description: 'Sales per category.',
    byUser: true,
  },
  { name: 'sales-by-user', label: 'By staff', description: 'Sales per cashier.', byUser: true },
  {
    name: 'sales-by-order-type',
    label: 'By order type',
    description: 'Dine-in, takeaway and delivery platforms, with service charge.',
    byUser: true,
    feature: 'dine_in',
  },
  {
    name: 'payments',
    label: 'Payments',
    description: 'Takings by payment method, less refunds.',
    byUser: true,
  },
  { name: 'taxes', label: 'Taxes', description: 'Tax collected per rate.', byUser: true },
  {
    name: 'promotions',
    label: 'Promotions',
    description: 'What each promotion gave away.',
    byUser: true,
    feature: 'promotions',
  },
  { name: 'returns', label: 'Returns', description: 'Every return with its refund.', byUser: true },
  {
    name: 'shifts',
    label: 'Shifts',
    description: 'Shifts with expected, counted and difference.',
    byUser: true,
  },
  {
    name: 'stock-valuation',
    label: 'Stock value',
    description: 'Current stock at cost.',
    snapshot: true,
  },
  {
    name: 'expiring',
    label: 'Expiring',
    description: 'Batches expired or expiring within 30 days.',
    snapshot: true,
    feature: 'batches',
  },
  {
    name: 'ingredient-usage',
    label: 'Ingredients used',
    description: 'Ingredients used up by sales per branch, at cost, less restocked returns.',
    feature: 'ingredients',
  },
  {
    name: 'food-cost',
    label: 'Food cost',
    description: 'Each dish’s net sales against the ingredients it used.',
    feature: 'ingredients',
  },
  {
    name: 'low-stock',
    label: 'Low stock',
    description: 'Items at or below their threshold.',
    snapshot: true,
  },
]

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const visibleReports = computed(() =>
  REPORTS.filter((r) => !r.feature || auth.hasFeature(r.feature)),
)

const current = computed<ReportInfo>(
  () => REPORTS.find((r) => r.name === route.params.report) ?? REPORTS[0]!,
)

// Business dates (YYYY-MM-DD, Asia/Colombo). The picker works in local timestamps.
const today = todayInColombo()
const toTimestamp = (ymd: string) => new Date(`${ymd}T00:00:00`).getTime()
const toYmd = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const range = ref<[number, number]>([toTimestamp(addDays(today, -29)), toTimestamp(today)])
const storeId = ref<string | null>(null)
const userId = ref<string | null>(null)

const staff = ref<User[]>([])
const staffOptions = computed(() => staff.value.map((u) => ({ label: u.name, value: u.id })))

const report = ref<Report<Record<string, unknown>> | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const exporting = ref(false)

const filters = computed<ReportFilters>(() => ({
  from: current.value.snapshot ? null : toYmd(range.value[0]),
  to: current.value.snapshot ? null : toYmd(range.value[1]),
  store_id: storeId.value,
  user_id: current.value.byUser ? userId.value : null,
}))

let requestId = 0
async function load(): Promise<void> {
  const id = ++requestId
  loading.value = true
  error.value = null
  try {
    const result = await anyReportApi.run(current.value.name, filters.value)
    if (id === requestId) report.value = result
  } catch (e) {
    if (id === requestId) {
      report.value = null
      error.value = errorMessage(e)
    }
  } finally {
    if (id === requestId) loading.value = false
  }
}

onMounted(async () => {
  // Only owners can list staff (for the staff filter).
  if (auth.can('staff.view')) {
    staff.value = await listAll<User>(api, '/users').catch(() => [])
  }
})

watch([() => current.value.name, filters], () => void load(), { immediate: true, deep: true })

// ---- Table ----
const HEADERS: Record<string, string> = {
  sales_count: 'Sales',
  lines_count: 'Lines',
  payments_count: 'Payments',
  rate_bps: 'Rate',
  is_inclusive: 'Inclusive',
  receipt_no: 'Receipt',
  user: 'Staff',
  sku: 'SKU',
  used_quantity: 'Used',
  returned_quantity: 'Put back',
  net_quantity: 'Net used',
  cost_cents: 'Cost',
  net_sales_cents: 'Net sales',
  food_cost_bps: 'Food cost %',
}

const ORDER_TYPES: Record<string, string> = {
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  uber_eats: 'Uber Eats',
  pickme: 'PickMe Food',
  retail: 'Shop sales',
}

function header(column: string): string {
  if (HEADERS[column]) return HEADERS[column]
  const text = column
    .replace(/_cents$/, '')
    .replace(/_id$/, '')
    .replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function cell(column: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (column.endsWith('_cents')) return formatMoney(Number(value))
  if (column === 'rate_bps') return formatRate(Number(value))
  if (column === 'food_cost_bps') return formatFoodCost(Number(value))
  if (column === 'unit') return value === 'l' ? 'L' : String(value)
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (column === 'method' || column === 'refund_method')
    return value === 'account'
      ? 'On account'
      : value === 'advance'
        ? 'Repair advance'
        : value === 'voucher'
          ? 'Voucher / store credit'
          : String(value).replace(/^./, (c) => c.toUpperCase())
  if (column === 'order_type') return ORDER_TYPES[String(value)] ?? String(value)
  return String(value)
}

const hidden = (column: string) => column.endsWith('_id') && column !== 'receipt_no'
const isNumeric = (column: string) =>
  /(_cents|_count|quantity|threshold|_bps)$/.test(column) || column === 'quantity'

const columns = computed<DataTableColumns<Record<string, unknown>>>(() =>
  (report.value?.columns ?? [])
    .filter((c) => !hidden(c))
    .map((c) => ({
      title: header(c),
      key: c,
      align: isNumeric(c) ? ('right' as const) : undefined,
      render: (row) => cell(c, row[c]),
    })),
)

const summary = computed(() => {
  const totals = report.value?.totals ?? {}
  const visible = (report.value?.columns ?? []).filter((c) => !hidden(c))
  if (!report.value?.rows.length || !Object.keys(totals).length || !visible.length) return undefined

  return () =>
    Object.fromEntries(
      visible.map((c, i) => [
        c,
        { value: i === 0 ? 'Total' : c in totals ? cell(c, totals[c]) : '' },
      ]),
    )
})

async function exportCsv(): Promise<void> {
  exporting.value = true
  try {
    const { blob, filename } = await anyReportApi.csv(current.value.name, filters.value)
    saveBlob(blob, filename ?? `${current.value.name}.csv`)
  } catch (e) {
    notifyError(e)
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <PageHeader title="Reports" :subtitle="current.description">
    <template #actions>
      <NButton :loading="exporting" :disabled="!report" @click="exportCsv">Export CSV</NButton>
    </template>
  </PageHeader>

  <NTabs
    :value="current.name"
    type="line"
    style="margin-bottom: 12px"
    @update:value="(name: string) => router.replace({ name: 'reports', params: { report: name } })"
  >
    <NTab v-for="r in visibleReports" :key="r.name" :name="r.name" :tab="r.label" />
  </NTabs>

  <NCard>
    <div class="toolbar">
      <NDatePicker
        v-if="!current.snapshot"
        v-model:value="range"
        type="daterange"
        :clearable="false"
        style="width: 280px"
      />
      <StoreSelect
        v-model="storeId"
        clearable
        :placeholder="auth.role === 'owner' ? 'All stores' : 'All my stores'"
        style="width: 200px"
      />
      <NSelect
        v-if="current.byUser && staffOptions.length"
        v-model:value="userId"
        :options="staffOptions"
        clearable
        filterable
        placeholder="All staff"
        style="width: 200px"
      />
    </div>
    <p v-if="!current.snapshot" class="muted" style="margin: -4px 0 12px; font-size: 12px">
      Dates are business days in Sri Lanka time. Each store's day ends at its own cut-off hour.
    </p>

    <NAlert v-if="error" type="error" style="margin-bottom: 12px">{{ error }}</NAlert>
    <NDataTable
      v-if="loading || report?.rows.length"
      :columns="columns"
      :data="report?.rows ?? []"
      :loading="loading"
      :summary="summary"
      :bordered="false"
      :scroll-x="Math.max(700, columns.length * 130)"
      :max-height="560"
    />
    <NEmpty v-else-if="!error" description="No data for these filters." style="padding: 32px 0" />
  </NCard>
</template>
