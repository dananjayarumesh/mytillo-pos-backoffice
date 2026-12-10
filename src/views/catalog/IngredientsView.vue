<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { itemsApi } from '@/api/endpoints'
import type { BaseUnit, Category, Item, StockLevel } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import {
  BASE_UNITS,
  formatUnitQuantity,
  packLabel,
  quantityCost,
  unitLabel,
} from '@/lib/ingredients'
import { formatMoney } from '@/lib/money'
import { stockByVariant } from '@/lib/stockPrices'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/**
 * Ingredients (ingredients feature, API decision #80): stock that recipes use up, bought on
 * purchase orders and moved between branches with transfers. Never sold at the till.
 */
const auth = useAuthStore()
const canManage = computed(() => auth.can('catalog.manage'))

const search = ref('')
const q = refDebounced(search, 300)
const list = useCursorList<Item>(itemsApi.list, () => ({ q: q.value, kind: 'ingredient' }))

/** Stock per ingredient across the branches the user can see. */
const stock = ref(new Map<string, string>())
async function loadStock(): Promise<void> {
  try {
    stock.value = stockByVariant(await listAll<StockLevel>(api, '/stock', { kind: 'ingredient' }))
  } catch (e) {
    notifyError(e)
  }
}

const categories = ref<Category[]>([])
const categoryOptions = computed(() =>
  categories.value.map((c) => ({ label: c.name, value: c.id })),
)

onMounted(async () => {
  await Promise.all([
    list.load(),
    loadStock(),
    listAll<Category>(api, '/categories')
      .then((c) => (categories.value = c))
      .catch(notifyError),
  ])
})

// ---- Form ----
const showForm = ref(false)
const editing = ref<Item | null>(null)
const form = reactive({
  name: '',
  category_id: null as string | null,
  base_unit: 'kg' as BaseUnit,
  pack_name: '',
  pack_size: null as number | null,
  cost_cents: null as number | null,
  is_active: true,
})
const saving = ref(false)
const errors = useFormErrors()
const FIELDS = ['name', 'category_id', 'base_unit', 'pack_name', 'pack_size', 'cost_cents']

function open(item: Item | null): void {
  editing.value = item
  form.name = item?.name ?? ''
  form.category_id = item?.category_id ?? null
  form.base_unit = item?.base_unit ?? 'kg'
  form.pack_name = item?.pack_name ?? ''
  form.pack_size = item?.pack_size ? Number(item.pack_size) : null
  form.cost_cents = item?.variants?.[0]?.cost_cents ?? null
  form.is_active = item?.is_active ?? true
  errors.clear()
  showForm.value = true
}

const hasPack = computed(() => !!form.pack_name.trim() && !!form.pack_size)
const packHint = computed(() =>
  hasPack.value && form.cost_cents !== null
    ? `${packLabel(form.pack_name.trim(), String(form.pack_size), form.base_unit)} costs ${formatMoney(quantityCost(String(form.pack_size), form.cost_cents))}`
    : '',
)

async function save(): Promise<void> {
  saving.value = true
  errors.clear()
  const pack = hasPack.value
    ? {
        pack_name: form.pack_name.trim(),
        pack_size: String(Math.round(form.pack_size! * 1000) / 1000),
      }
    : { pack_name: null, pack_size: null }
  const common = {
    name: form.name.trim(),
    category_id: form.category_id,
    base_unit: form.base_unit,
    is_active: form.is_active,
    ...pack,
  }
  try {
    if (editing.value) {
      await itemsApi.update(editing.value.id, common)
      const variant = editing.value.variants?.[0]
      if (variant && variant.cost_cents !== form.cost_cents) {
        await itemsApi.updateVariant(editing.value.id, variant.id, { cost_cents: form.cost_cents })
      }
    } else {
      await itemsApi.create({ ...common, kind: 'ingredient', cost_cents: form.cost_cents })
    }
    showForm.value = false
    notifySuccess('Ingredient saved')
    await list.reload()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(item: Item): Promise<void> {
  if (
    !(await confirmAction({
      title: `Delete ${item.name}?`,
      content: 'Recipes that use it stop using it up. Past sales and stock history keep it.',
    }))
  )
    return
  try {
    await itemsApi.remove(item.id)
    notifySuccess('Ingredient deleted')
    await list.reload()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Item>>(() => [
  {
    title: 'Ingredient',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.category?.name ?? ''),
      ]),
  },
  { title: 'Unit', key: 'base_unit', render: (row) => unitLabel(row.base_unit) || '—' },
  {
    title: 'Bought in',
    key: 'pack',
    render: (row) => packLabel(row.pack_name, row.pack_size, row.base_unit) || '—',
  },
  {
    title: 'Last cost',
    key: 'cost',
    align: 'right',
    render: (row) => {
      const cost = row.variants?.[0]?.cost_cents
      return cost == null ? '—' : `${formatMoney(cost)} / ${unitLabel(row.base_unit)}`
    },
  },
  {
    title: 'In stock (all branches)',
    key: 'stock',
    align: 'right',
    render: (row) => {
      const qty = stock.value.get(row.variants?.[0]?.id ?? '') ?? '0.000'
      return h(NSpace, { justify: 'end', size: 6, align: 'center' }, () => [
        Number(qty) < 0
          ? h(NTag, { size: 'small', type: 'error', bordered: false }, () => 'Negative')
          : null,
        h(
          'span',
          { style: 'font-variant-numeric: tabular-nums' },
          formatUnitQuantity(qty, row.base_unit),
        ),
      ])
    },
  },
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
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Item) =>
            h(NSpace, { justify: 'end' }, () => [
              h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit'),
              h(
                NButton,
                { size: 'small', type: 'error', ghost: true, onClick: () => remove(row) },
                () => 'Delete',
              ),
            ]),
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader
    title="Ingredients"
    subtitle="Stock your recipes use up. Buy them on purchase orders, move them to branches with transfers; selling a dish takes them from that branch."
  >
    <template #actions>
      <NButton v-if="canManage" type="primary" data-test="new-ingredient" @click="open(null)"
        >Add ingredient</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by name or code"
        class="toolbar__search"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="820"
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
    :title="editing ? 'Edit ingredient' : 'Add ingredient'"
    style="max-width: 560px"
  >
    <FormErrors :messages="errors.unmatched(FIELDS)" />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
      >
        <NInput v-model:value="form.name" placeholder="e.g. Basmati rice" />
      </NFormItem>
      <NFormItem label="Category (optional)">
        <NSelect
          v-model:value="form.category_id"
          :options="categoryOptions"
          clearable
          filterable
          placeholder="No category"
        />
      </NFormItem>
      <NFormItem
        label="Unit"
        :feedback="
          errors.feedback('base_unit') ?? 'Stock is counted and recipes are written in this unit.'
        "
        :validation-status="errors.status('base_unit')"
      >
        <NSelect v-model:value="form.base_unit" :options="BASE_UNITS" />
      </NFormItem>
      <NAlert
        v-if="editing && editing.base_unit !== form.base_unit"
        type="warning"
        :show-icon="false"
        style="margin-bottom: 16px"
      >
        Changing the unit doesn't convert stock or recipes already recorded. Check both afterwards.
      </NAlert>
      <NSpace :wrap="false">
        <NFormItem
          label="Bought in (optional)"
          :feedback="errors.feedback('pack_name')"
          :validation-status="errors.status('pack_name')"
        >
          <NInput v-model:value="form.pack_name" placeholder="e.g. Bag" style="width: 160px" />
        </NFormItem>
        <NFormItem
          :label="`${unitLabel(form.base_unit)} per pack`"
          :feedback="errors.feedback('pack_size')"
          :validation-status="errors.status('pack_size')"
        >
          <NInputNumber
            v-model:value="form.pack_size"
            :min="0"
            placeholder="e.g. 25"
            style="width: 160px"
          />
        </NFormItem>
      </NSpace>
      <NFormItem
        :label="`Cost per ${unitLabel(form.base_unit)}`"
        :feedback="
          errors.feedback('cost_cents') ??
          (packHint || 'Deliveries update it. Recipes use it for food cost.')
        "
        :validation-status="errors.status('cost_cents')"
      >
        <MoneyInput v-model="form.cost_cents" />
      </NFormItem>
      <NFormItem label="Active">
        <NSwitch v-model:value="form.is_active" />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!form.name.trim()"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
