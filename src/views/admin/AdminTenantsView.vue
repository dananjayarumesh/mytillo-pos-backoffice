<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpace,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { adminTenantsApi, authApi } from '@/api/endpoints'
import type {
  AdminTenant,
  BusinessType,
  BusinessTypeCatalog,
  FeatureKey,
  TenantStatus,
} from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { BUSINESS_TYPE_LABELS, FEATURE_LABELS, businessTypeLabel } from '@/lib/businessTypes'
import { formatDate, formatDateTime } from '@/lib/dates'
import { notifySuccess } from '@/ui/feedback'

const STATUS_OPTIONS = [
  { label: 'Trial', value: 'trial' },
  { label: 'Active', value: 'active' },
  { label: 'Expired', value: 'expired' },
  { label: 'Suspended', value: 'suspended' },
]

const STATUS_TYPE: Record<TenantStatus, 'info' | 'success' | 'warning' | 'error'> = {
  trial: 'info',
  active: 'success',
  expired: 'warning',
  suspended: 'error',
}

const search = ref('')
const q = refDebounced(search, 300)
const status = ref<TenantStatus | null>(null)
const list = useCursorList<AdminTenant>(adminTenantsApi.list, () => ({
  q: q.value,
  status: status.value,
}))
// Business types and which features each gets by default (the API's feature catalog).
const catalog = ref<BusinessTypeCatalog>({
  business_types: (Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((key) => ({
    key,
    label: BUSINESS_TYPE_LABELS[key],
  })),
  features: [],
})
const typeOptions = computed(() =>
  catalog.value.business_types.map((t) => ({ label: t.label, value: t.key })),
)

onMounted(async () => {
  await list.load()
  try {
    catalog.value = await authApi.businessTypes()
  } catch {
    // Without the catalog the type can still be changed; feature overrides are hidden.
  }
})

function statusTag(row: AdminTenant) {
  const tags = [
    h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[row.status] }, () => row.status),
  ]
  if (row.effective_status !== row.status) {
    tags.push(
      h(
        NTag,
        { size: 'small', bordered: false, type: STATUS_TYPE[row.effective_status] },
        () => `effectively ${row.effective_status}`,
      ),
    )
  }
  return h(NSpace, { size: 4 }, () => tags)
}

const columns: DataTableColumns<AdminTenant> = [
  {
    title: 'Business',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.owner_email),
      ]),
  },
  { title: 'Status', key: 'status', render: statusTag },
  { title: 'Type', key: 'business_type', render: (row) => businessTypeLabel(row.business_type) },
  {
    title: 'Verified',
    key: 'email_verified_at',
    render: (row) => (row.email_verified_at ? 'Yes' : 'No'),
  },
  { title: 'Trial ends', key: 'trial_ends_at', render: (row) => formatDate(row.trial_ends_at) },
  { title: 'Paid until', key: 'paid_until', render: (row) => formatDate(row.paid_until) },
  { title: 'Stores', key: 'stores', render: (row) => `${row.usage.stores} / ${row.max_stores}` },
  {
    title: 'Devices',
    key: 'devices',
    render: (row) => `${row.usage.devices} / ${row.max_devices}`,
  },
  {
    title: 'Staff',
    key: 'staff',
    render: (row) => `${row.usage.staff} / ${row.max_staff ?? '∞'}`,
  },
  {
    title: 'Last sale',
    key: 'last_sale_at',
    render: (row) => formatDateTime(row.usage.last_sale_at),
  },
  {
    title: '',
    key: 'actions',
    align: 'right',
    // Pinned so the buttons stay visible when the table scrolls sideways.
    fixed: 'right',
    width: 150,
    render: (row) =>
      h(NSpace, { size: 8, justify: 'end', wrap: false }, () => [
        h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit'),
        h(
          NButton,
          { size: 'small', type: 'error', secondary: true, onClick: () => askDelete(row) },
          () => 'Delete',
        ),
      ]),
  },
]

// ---- Delete ----
const deleting = ref<AdminTenant | null>(null)
const showDelete = ref(false)
const confirmName = ref('')
const deleteBusy = ref(false)
const deleteErrors = useFormErrors()
const canDelete = computed(() => !!deleting.value && confirmName.value === deleting.value.name)

function askDelete(tenant: AdminTenant): void {
  deleting.value = tenant
  confirmName.value = ''
  deleteErrors.clear()
  showDelete.value = true
}

async function destroy(): Promise<void> {
  if (!deleting.value || !canDelete.value) return
  deleteBusy.value = true
  try {
    await adminTenantsApi.destroy(deleting.value.id, confirmName.value)
    showDelete.value = false
    notifySuccess(`${deleting.value.name} and all its data were deleted.`)
    await list.reload()
  } catch (e) {
    deleteErrors.handle(e)
  } finally {
    deleteBusy.value = false
  }
}

// ---- Edit ----
const showForm = ref(false)
const editing = ref<AdminTenant | null>(null)
const form = reactive({
  status: 'trial' as TenantStatus,
  paid_until: null as number | null,
  max_stores: 1,
  max_devices: 2,
  /** null = unlimited. */
  max_staff: null as number | null,
  business_type: 'general' as BusinessType,
  /** Per feature: 'default' (follow the business type), 'on' or 'off'. */
  overrides: {} as Partial<Record<FeatureKey, 'default' | 'on' | 'off'>>,
})
const saving = ref(false)

function defaultOn(feature: FeatureKey): boolean {
  return !!catalog.value.features
    .find((f) => f.key === feature)
    ?.business_types.includes(form.business_type)
}

function overrideOptions(feature: FeatureKey) {
  return [
    { label: `Default for type (${defaultOn(feature) ? 'on' : 'off'})`, value: 'default' },
    { label: 'Always on', value: 'on' },
    { label: 'Always off', value: 'off' },
  ]
}
const errors = useFormErrors()

function open(tenant: AdminTenant): void {
  editing.value = tenant
  form.status = tenant.status
  form.paid_until = tenant.paid_until ? new Date(tenant.paid_until).getTime() : null
  form.max_stores = tenant.max_stores
  form.max_devices = tenant.max_devices
  form.max_staff = tenant.max_staff
  form.business_type = tenant.business_type
  form.overrides = Object.fromEntries(
    catalog.value.features.map((f) => {
      const value = tenant.feature_overrides[f.key]
      return [f.key, value === undefined ? 'default' : value ? 'on' : 'off']
    }),
  )
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  if (!editing.value) return
  saving.value = true
  try {
    await adminTenantsApi.update(editing.value.id, {
      status: form.status,
      // End of the chosen day, so "paid until 31 Dec" covers all of 31 Dec.
      paid_until: form.paid_until
        ? new Date(new Date(form.paid_until).setHours(23, 59, 59, 0)).toISOString()
        : null,
      max_stores: form.max_stores,
      max_devices: form.max_devices,
      max_staff: form.max_staff,
      business_type: form.business_type,
      feature_overrides: Object.fromEntries(
        Object.entries(form.overrides).map(([key, mode]) => [
          key,
          mode === 'default' ? null : mode === 'on',
        ]),
      ),
    })
    showForm.value = false
    notifySuccess('Tenant updated. The change is in the audit log.')
    await list.reload()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageHeader
    title="Tenants"
    subtitle="Businesses on the platform, their status, billing dates and usage."
  />

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by business or owner email"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="STATUS_OPTIONS"
        clearable
        placeholder="Any status"
        style="width: 160px"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="1400"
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
    v-model:show="showForm"
    preset="card"
    :title="editing?.name ?? 'Tenant'"
    style="max-width: 560px"
  >
    <FormErrors
      :messages="
        errors.unmatched([
          'status',
          'paid_until',
          'max_stores',
          'max_devices',
          'max_staff',
          'business_type',
          'feature_overrides',
        ])
      "
    />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Status"
        :feedback="errors.feedback('status')"
        :validation-status="errors.status('status')"
      >
        <NSelect v-model:value="form.status" :options="STATUS_OPTIONS" />
      </NFormItem>
      <NFormItem
        label="Paid until"
        :feedback="errors.feedback('paid_until') ?? 'Leave empty if unpaid'"
        :validation-status="errors.status('paid_until')"
      >
        <NDatePicker v-model:value="form.paid_until" type="date" clearable style="width: 100%" />
      </NFormItem>
      <NSpace :wrap="false" :size="16">
        <NFormItem
          label="Max stores"
          :feedback="errors.feedback('max_stores')"
          :validation-status="errors.status('max_stores')"
        >
          <NInputNumber v-model:value="form.max_stores" :min="1" :max="1000" />
        </NFormItem>
        <NFormItem
          label="Max devices"
          :feedback="errors.feedback('max_devices')"
          :validation-status="errors.status('max_devices')"
        >
          <NInputNumber v-model:value="form.max_devices" :min="1" :max="10000" />
        </NFormItem>
        <NFormItem
          label="Max staff"
          :feedback="errors.feedback('max_staff') ?? 'Managers and cashiers. Empty = unlimited.'"
          :validation-status="errors.status('max_staff')"
        >
          <NInputNumber
            v-model:value="form.max_staff"
            :min="0"
            :max="10000"
            clearable
            placeholder="Unlimited"
          />
        </NFormItem>
      </NSpace>
      <NFormItem
        label="Business type"
        :feedback="errors.feedback('business_type') ?? 'Decides which features the business gets.'"
        :validation-status="errors.status('business_type')"
      >
        <NSelect v-model:value="form.business_type" :options="typeOptions" />
      </NFormItem>
      <template v-if="catalog.features.length">
        <h4 class="features-title">Features</h4>
        <NFormItem
          v-for="feature in catalog.features"
          :key="feature.key"
          :label="FEATURE_LABELS[feature.key] ?? feature.label"
          label-placement="left"
          :label-width="220"
          :show-feedback="false"
          style="margin-bottom: 8px"
        >
          <NSelect
            v-model:value="form.overrides[feature.key]"
            :options="overrideOptions(feature.key)"
          />
        </NFormItem>
      </template>
      <NSpace justify="end" style="margin-top: 16px">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving">Save</NButton>
      </NSpace>
    </NForm>
  </NModal>

  <NModal
    v-model:show="showDelete"
    preset="card"
    :title="`Delete ${deleting?.name ?? 'tenant'}?`"
    style="max-width: 480px"
  >
    <NAlert type="error" :show-icon="false" style="margin-bottom: 16px">
      This permanently deletes the business and everything in it: stores, staff and their logins,
      items and images, sales, stock, customers and the audit log. Tills paired to it stop
      working. <strong>There is no undo.</strong>
    </NAlert>
    <FormErrors :messages="deleteErrors.unmatched(['confirm_name'])" />
    <NForm @submit.prevent="destroy">
      <NFormItem
        :label="`Type ${deleting?.name ?? ''} to confirm`"
        :feedback="deleteErrors.feedback('confirm_name')"
        :validation-status="deleteErrors.status('confirm_name')"
      >
        <NInput v-model:value="confirmName" :placeholder="deleting?.name" autocomplete="off" />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="showDelete = false">Cancel</NButton>
        <NButton type="error" attr-type="submit" :disabled="!canDelete" :loading="deleteBusy">
          Delete permanently
        </NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>

<style scoped>
.features-title {
  margin: 4px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
