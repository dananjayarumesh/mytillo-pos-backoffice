<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NDataTable,
  NDynamicTags,
  NEmpty,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NImage,
  NInput,
  NInputNumber,
  NModal,
  NRadio,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSkeleton,
  NSpace,
  NSwitch,
  NTag,
  NUpload,
  type DataTableColumns,
  type UploadCustomRequestOptions,
} from 'naive-ui'
import { api, listAll } from '@/api'
import {
  itemsApi,
  type ItemOption,
  type VariantInput,
  modifierGroupsApi,
  recipesApi,
} from '@/api/endpoints'
import RecipeEditor from '@/components/RecipeEditor.vue'
import type {
  RecipeLineInput,
  VariantRecipe,
  BarcodeType,
  Category,
  Item,
  ModifierGroup,
  OldStockChoice,
  StockLevel,
  StockPrice,
  TaxRate,
  UnitType,
  Variant,
} from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import VariantStockGrid from '@/components/VariantStockGrid.vue'
import { variantCombos } from '@/lib/variantCombos'
import { useFormErrors } from '@/composables/useFormErrors'
import { itemNameExample } from '@/lib/businessTypes'
import { formatDate } from '@/lib/dates'
import { formatMoney, formatQuantity, formatRate } from '@/lib/money'
import { oldPricesByVariant, pricesApply, stockByVariant, sumQuantities } from '@/lib/stockPrices'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const props = defineProps<{ id?: string }>()

const auth = useAuthStore()
// Weighed items need the weighed_goods feature; an existing weighed item still shows its unit.
// Serial numbers and warranty are an electronics feature; an item that already tracks
// serials keeps showing the settings.
const showSerials = computed(
  () => auth.hasFeature('serial_numbers') || form.tracks_serials || form.warranty_months !== null,
)
/** Only sent when shown, so other business types never hit the feature check. */
const serialFields = () =>
  showSerials.value
    ? {
        tracks_serials: form.tracks_serials,
        warranty_months: form.warranty_months ? Math.round(form.warranty_months) : null,
      }
    : {}
// Supermarkets: expiry dates and batches.
const showExpiry = computed(() => auth.hasFeature('batches') || form.tracks_expiry)
const expiryFields = () => (showExpiry.value ? { tracks_expiry: form.tracks_expiry } : {})

// Restaurants price dishes by recipe, not by cost, and never scan menu items: no cost, SKU or barcodes.
const retailFields = computed(() => auth.tenant?.business_type !== 'restaurant')
const showUnitType = computed(() => auth.hasFeature('weighed_goods') || form.unit_type === 'weight')
const router = useRouter()
const isNew = computed(() => !props.id)
const canManage = computed(() => auth.can('catalog.manage'))

const loading = ref(true)
const item = ref<Item | null>(null)
const categories = ref<Category[]>([])
const taxRates = ref<TaxRate[]>([])
// Restaurants: add-on and option groups (modifiers feature).
const modifierGroups = ref<ModifierGroup[]>([])
const showModifiers = computed(
  () => auth.hasFeature('modifiers') || form.modifier_group_ids.length > 0,
)
const modifierOptions = computed(() =>
  modifierGroups.value.map((g) => ({ label: g.name, value: g.id })),
)
/** Only sent when shown, so other business types never hit the feature check. */
const modifierFields = () =>
  showModifiers.value ? { modifier_group_ids: form.modifier_group_ids } : {}

const categoryOptions = computed(() =>
  categories.value.map((c) => ({ label: c.name, value: c.id })),
)
const taxOptions = computed(() =>
  taxRates.value.map((t) => ({
    label: `${t.name} (${formatRate(t.rate_bps)}${t.is_inclusive ? ', incl.' : ''})`,
    value: t.id,
  })),
)

// ---- General details (create + edit) ----
const form = reactive({
  name: '',
  category_id: null as string | null,
  unit_type: 'each' as UnitType,
  track_stock: true,
  tracks_serials: false,
  tracks_expiry: false,
  warranty_months: null as number | null,
  is_active: true,
  description: '',
  tax_rate_ids: [] as string[],
  modifier_group_ids: [] as string[],
})
const saving = ref(false)
const errors = useFormErrors()

// ---- Create only: one default variant, or option combinations ----
const variantMode = ref<'single' | 'options'>('single')
const single = reactive({
  price_cents: null as number | null,
  cost_cents: null as number | null,
  sku: '',
  barcodes: [] as string[],
})
const options = ref<ItemOption[]>([{ name: 'Size', values: [] }])
// Typed per combination key, so prices survive adding or removing other values.
const comboPrices = reactive<
  Record<string, { price_cents: number | null; cost_cents: number | null; sku: string }>
>({})
const combos = computed(() => variantCombos(options.value))
const comboRows = computed(() =>
  combos.value.map((c) => {
    comboPrices[c.key] ??= { price_cents: null, cost_cents: null, sku: '' }
    return { ...c, fields: comboPrices[c.key]! }
  }),
)
const combosMissingPrice = computed(
  () => comboRows.value.filter((r) => r.fields.price_cents === null).length,
)

/** Copies the first row's price and cost to every row. */
function applyFirstToAll(): void {
  const [first, ...rest] = comboRows.value
  if (!first) return
  for (const row of rest) {
    row.fields.price_cents = first.fields.price_cents
    row.fields.cost_cents = first.fields.cost_cents
  }
}

function fillForm(source: Item): void {
  form.name = source.name
  form.category_id = source.category_id
  form.unit_type = source.unit_type
  form.track_stock = source.track_stock
  form.tracks_serials = source.tracks_serials ?? false
  form.tracks_expiry = source.tracks_expiry ?? false
  form.warranty_months = source.warranty_months ?? null
  form.is_active = source.is_active
  form.description = source.description ?? ''
  form.tax_rate_ids = [...(source.tax_rate_ids ?? [])]
  form.modifier_group_ids = [...(source.modifier_group_ids ?? [])]
}

async function loadItem(): Promise<void> {
  if (!props.id) return
  item.value = await itemsApi.get(props.id)
  // Ingredients are edited on their own page.
  if (item.value.kind === 'ingredient') {
    await router.replace({ name: 'ingredients' })
    return
  }
  fillForm(item.value)
  await Promise.all([loadStockPrices(), loadStockLevels(), loadRecipes()])
}

// ---- Recipes per variant (ingredients feature) ----
const recipes = ref<VariantRecipe[]>([])
const showRecipes = computed(() => auth.hasFeature('ingredients') && !!item.value)
const savingRecipe = ref<string | null>(null)
async function loadRecipes(): Promise<void> {
  if (!item.value || !showRecipes.value) {
    recipes.value = []
    return
  }
  try {
    recipes.value = await recipesApi.forItem(item.value.id)
  } catch (e) {
    notifyError(e)
  }
}
async function saveRecipe(variantIds: string[], lines: RecipeLineInput[]): Promise<void> {
  if (!item.value) return
  savingRecipe.value = variantIds[0] ?? null
  try {
    for (const id of variantIds) await recipesApi.saveVariant(item.value.id, id, lines)
    notifySuccess(variantIds.length > 1 ? 'Recipe saved for every variant' : 'Recipe saved')
    await loadRecipes()
  } catch (e) {
    notifyError(e)
  } finally {
    savingRecipe.value = null
  }
}

// ---- Stock on hand per variant (every store the user can see) ----
const stockLevels = ref<StockLevel[]>([])
const showStock = computed(() => !!item.value?.track_stock && auth.can('stock.view'))
async function loadStockLevels(): Promise<void> {
  if (!item.value || !showStock.value) {
    stockLevels.value = []
    return
  }
  try {
    stockLevels.value = await listAll<StockLevel>(api, '/stock', { item_id: item.value.id })
  } catch {
    stockLevels.value = []
  }
}
const variantStock = computed(() => stockByVariant(stockLevels.value))

// ---- Old stock at old prices (multi_price) ----
const stockPrices = ref<StockPrice[]>([])
const multiPrice = computed(
  () => !!item.value?.track_stock && pricesApply(auth.hasFeature('multi_price'), item.value),
)
async function loadStockPrices(): Promise<void> {
  if (!item.value || !multiPrice.value) {
    stockPrices.value = []
    return
  }
  try {
    stockPrices.value = await itemsApi.stockPrices(item.value.id)
  } catch {
    stockPrices.value = []
  }
}
/** Variant id → old prices still held (any store). */
const oldPrices = computed(() => oldPricesByVariant(stockPrices.value))

onMounted(async () => {
  try {
    const [cats, taxes] = await Promise.all([
      listAll<Category>(api, '/categories'),
      listAll<TaxRate>(api, '/tax-rates'),
      loadItem(),
      auth.hasFeature('modifiers')
        ? modifierGroupsApi.list().then((g) => (modifierGroups.value = g))
        : Promise.resolve(),
    ])
    categories.value = cats
    taxRates.value = taxes
    if (isNew.value) {
      // New items get the default tax rate unless the user changes it.
      form.tax_rate_ids = taxes.filter((t) => t.is_default).map((t) => t.id)
    }
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})

watch(
  () => props.id,
  () => void loadItem().catch(notifyError),
)

const createInline = [
  'name',
  'category_id',
  'unit_type',
  'tracks_serials',
  'tracks_expiry',
  'warranty_months',
  'description',
  'tax_rate_ids',
  'modifier_group_ids',
  'price_cents',
  'cost_cents',
  'sku',
  'barcodes',
  'options',
]

async function create(): Promise<void> {
  saving.value = true
  errors.clear()

  const variants =
    variantMode.value === 'single'
      ? {
          price_cents: single.price_cents ?? 0,
          cost_cents: single.cost_cents,
          sku: single.sku.trim() || null,
          barcodes: single.barcodes,
        }
      : {
          variants: comboRows.value.map((r) => ({
            name: r.name,
            option_values: r.option_values,
            price_cents: r.fields.price_cents ?? 0,
            cost_cents: r.fields.cost_cents,
            sku: r.fields.sku.trim() || null,
          })),
        }

  try {
    const created = await itemsApi.create({
      name: form.name.trim(),
      category_id: form.category_id,
      unit_type: form.unit_type,
      track_stock: form.track_stock,
      ...serialFields(),
      ...expiryFields(),
      is_active: form.is_active,
      description: form.description.trim() || null,
      tax_rate_ids: form.tax_rate_ids,
      ...modifierFields(),
      ...variants,
    })
    notifySuccess('Item created')
    await router.replace({ name: 'item-edit', params: { id: created.id } })
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function saveDetails(): Promise<void> {
  if (!item.value) return
  saving.value = true
  errors.clear()

  try {
    item.value = await itemsApi.update(item.value.id, {
      name: form.name.trim(),
      category_id: form.category_id,
      unit_type: form.unit_type,
      track_stock: form.track_stock,
      ...serialFields(),
      ...expiryFields(),
      is_active: form.is_active,
      description: form.description.trim() || null,
      tax_rate_ids: form.tax_rate_ids,
      ...modifierFields(),
    })
    fillForm(item.value)
    notifySuccess('Item saved')
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function removeItem(): Promise<void> {
  if (!item.value) return
  const ok = await confirmAction({
    title: `Delete "${item.value.name}"?`,
    content:
      'The item and its variants are removed from the catalog. Past sales keep their records.',
  })
  if (!ok) return

  try {
    await itemsApi.remove(item.value.id)
    notifySuccess('Item deleted')
    await router.push({ name: 'items' })
  } catch (e) {
    notifyError(e)
  }
}

// ---- Image ----
const uploading = ref(false)

async function uploadImage({ file, onFinish, onError }: UploadCustomRequestOptions): Promise<void> {
  if (!item.value || !file.file) return
  uploading.value = true
  try {
    item.value = await itemsApi.uploadImage(item.value.id, file.file)
    onFinish()
    notifySuccess('Image uploaded')
  } catch (e) {
    onError()
    notifyError(e)
  } finally {
    uploading.value = false
  }
}

async function removeImage(): Promise<void> {
  if (!item.value) return
  try {
    item.value = await itemsApi.removeImage(item.value.id)
  } catch (e) {
    notifyError(e)
  }
}

// ---- Variants (edit mode) ----
const showVariant = ref(false)
const editingVariant = ref<Variant | null>(null)
const variantForm = reactive({
  name: '',
  sku: '',
  price_cents: null as number | null,
  cost_cents: null as number | null,
  is_active: true,
  barcodes: [] as string[],
  oldStock: 'reprice' as OldStockChoice,
})
const variantErrors = useFormErrors()

/** The edited variant's stock by store and price; stores holding nothing are left out. */
const variantPrices = computed(() => {
  const id = editingVariant.value?.id
  if (!id) return []
  const rows = stockPrices.value.filter((r) => r.variant_id === id)
  const held = new Set(rows.filter((r) => Number(r.quantity) !== 0).map((r) => r.store_id))
  return rows.filter((r) => held.has(r.store_id) && (r.current || Number(r.quantity) > 0))
})
const variantPriceStores = computed(() => [...new Set(variantPrices.value.map((r) => r.store))])
function storeTotal(store: string): string {
  return sumQuantities(variantPrices.value.filter((r) => r.store === store).map((r) => r.quantity))
}
const pricesTotal = computed(() => sumQuantities(variantPrices.value.map((r) => r.quantity)))
/** A new price on a variant holding stock asks what happens to that stock. */
const askOldStock = computed(
  () =>
    multiPrice.value &&
    !!editingVariant.value &&
    variantForm.price_cents !== null &&
    variantForm.price_cents !== editingVariant.value.price_cents &&
    variantPrices.value.some((r) => Number(r.quantity) > 0),
)

// Moving old stock to another price, or merging it into the current price.
const repricing = reactive({ key: '', to: null as number | null, busy: false })
const priceKey = (r: StockPrice) => `${r.store_id}|${r.price_cents}`
async function repriceOld(row: StockPrice, to: number | null): Promise<void> {
  if (!item.value || !editingVariant.value || to === null) return
  repricing.busy = true
  try {
    await itemsApi.repriceStock(item.value.id, {
      variant_id: editingVariant.value.id,
      store_id: row.store_id,
      from_price_cents: row.price_cents,
      to_price_cents: to,
    })
    repricing.key = ''
    notifySuccess(
      to === editingVariant.value.price_cents
        ? `Merged into ${formatMoney(to)}`
        : `Moved to ${formatMoney(to)}`,
    )
    await loadStockPrices()
  } catch (e) {
    notifyError(e)
  } finally {
    repricing.busy = false
  }
}
const savingVariant = ref(false)

function openVariant(variant: Variant | null): void {
  editingVariant.value = variant
  variantForm.name = variant?.name ?? ''
  variantForm.sku = variant?.sku ?? ''
  variantForm.price_cents = variant?.price_cents ?? null
  variantForm.cost_cents = variant?.cost_cents ?? null
  variantForm.is_active = variant?.is_active ?? true
  variantForm.barcodes = []
  variantForm.oldStock = 'reprice'
  repricing.key = ''
  variantErrors.clear()
  showVariant.value = true
}

async function saveVariant(): Promise<void> {
  if (!item.value) return
  savingVariant.value = true
  const body: VariantInput = {
    name: variantForm.name.trim(),
    sku: variantForm.sku.trim() || null,
    price_cents: variantForm.price_cents ?? 0,
    cost_cents: variantForm.cost_cents,
    is_active: variantForm.is_active,
  }

  try {
    if (editingVariant.value) {
      await itemsApi.updateVariant(item.value.id, editingVariant.value.id, {
        ...body,
        ...(askOldStock.value ? { old_stock: variantForm.oldStock } : {}),
      })
    } else {
      await itemsApi.addVariant(item.value.id, { ...body, barcodes: variantForm.barcodes })
    }
    showVariant.value = false
    notifySuccess('Variant saved')
    await loadItem()
  } catch (e) {
    variantErrors.handle(e)
  } finally {
    savingVariant.value = false
  }
}

async function removeVariant(variant: Variant): Promise<void> {
  if (!item.value) return
  const ok = await confirmAction({
    title: `Delete variant "${variant.name}"?`,
    content: 'Past sales keep their records.',
  })
  if (!ok) return

  try {
    await itemsApi.removeVariant(item.value.id, variant.id)
    notifySuccess('Variant deleted')
    await loadItem()
  } catch (e) {
    notifyError(e)
  }
}

// Generate variants from options
const showGenerate = ref(false)
const generateOptions = ref<ItemOption[]>([{ name: 'Size', values: [] }])
const generatePrice = reactive({
  price_cents: null as number | null,
  cost_cents: null as number | null,
})
const generateErrors = useFormErrors()
const generating = ref(false)

function openGenerate(): void {
  // Start from the option names the item already uses.
  const names = Object.keys(item.value?.variants?.[0]?.option_values ?? {})
  generateOptions.value = (names.length ? names : ['Size']).map((name) => ({
    name,
    values: [
      ...new Set(
        (item.value?.variants ?? [])
          .map((v) => v.option_values?.[name])
          .filter((v): v is string => !!v),
      ),
    ],
  }))
  generatePrice.price_cents = item.value?.variants?.[0]?.price_cents ?? null
  generatePrice.cost_cents = item.value?.variants?.[0]?.cost_cents ?? null
  generateErrors.clear()
  showGenerate.value = true
}

async function generate(): Promise<void> {
  if (!item.value) return
  generating.value = true
  try {
    const created = await itemsApi.generateVariants(item.value.id, {
      options: generateOptions.value.filter((o) => o.name.trim() && o.values.length),
      price_cents: generatePrice.price_cents ?? 0,
      cost_cents: generatePrice.cost_cents,
    })
    showGenerate.value = false
    notifySuccess(
      created.length
        ? `${created.length} variant(s) added`
        : 'All those combinations already exist',
    )
    await loadItem()
  } catch (e) {
    generateErrors.handle(e)
  } finally {
    generating.value = false
  }
}

// Barcodes
const showBarcode = ref(false)
const barcodeVariant = ref<Variant | null>(null)
const barcodeForm = reactive({ barcode: '', type: null as BarcodeType | null })
const barcodeErrors = useFormErrors()
const savingBarcode = ref(false)

function openBarcode(variant: Variant): void {
  barcodeVariant.value = variant
  barcodeForm.barcode = ''
  barcodeForm.type = null
  barcodeErrors.clear()
  showBarcode.value = true
}

async function saveBarcode(): Promise<void> {
  if (!barcodeVariant.value) return
  savingBarcode.value = true
  try {
    const created = await itemsApi.addBarcode(barcodeVariant.value.id, {
      barcode: barcodeForm.barcode.trim() || null,
      type: barcodeForm.type,
    })
    showBarcode.value = false
    notifySuccess(barcodeForm.barcode.trim() ? 'Barcode added' : `Generated ${created.barcode}`)
    await loadItem()
  } catch (e) {
    barcodeErrors.handle(e)
  } finally {
    savingBarcode.value = false
  }
}

async function removeBarcode(variant: Variant, barcodeId: string): Promise<void> {
  try {
    await itemsApi.removeBarcode(variant.id, barcodeId)
    await loadItem()
  } catch (e) {
    notifyError(e)
  }
}

const perKg = computed(() => (form.unit_type === 'weight' ? ' / kg' : ''))

const variantColumns = computed<DataTableColumns<Variant>>(() => [
  {
    title: 'Variant',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        row.option_values
          ? h(
              'div',
              { class: 'muted', style: 'font-size: 12px' },
              Object.entries(row.option_values)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · '),
            )
          : null,
      ]),
  },
  ...(retailFields.value ? [{ title: 'SKU', key: 'sku' }] : []),
  {
    title: 'Price',
    key: 'price_cents',
    render: (row) => {
      const old = oldPrices.value.get(row.id)
      return old
        ? h('div', [
            h('div', formatMoney(row.price_cents) + perKg.value),
            h(
              'div',
              { class: 'muted', style: 'font-size: 12px' },
              `${old.length + 1} prices in stock`,
            ),
          ])
        : formatMoney(row.price_cents) + perKg.value
    },
  },
  ...(showStock.value
    ? [
        {
          title: 'In stock',
          key: 'in_stock',
          render: (row: Variant) =>
            formatQuantity(variantStock.value.get(row.id) ?? '0', item.value?.unit_type),
        },
      ]
    : []),
  ...(retailFields.value
    ? [
        {
          title: 'Cost',
          key: 'cost_cents',
          render: (row: Variant) => formatMoney(row.cost_cents),
        },
        {
          title: 'Barcodes',
          key: 'barcodes',
          render: (row: Variant) =>
            h(NSpace, { size: 4 }, () => [
              ...(row.barcodes ?? []).map((b) =>
                h(
                  NTag,
                  {
                    size: 'small',
                    closable: canManage.value,
                    onClose: () => removeBarcode(row, b.id),
                  },
                  () => b.barcode,
                ),
              ),
              canManage.value
                ? h(
                    NButton,
                    { size: 'tiny', dashed: true, onClick: () => openBarcode(row) },
                    () => '+ Barcode',
                  )
                : null,
            ]),
        },
      ]
    : []),
  {
    title: 'Status',
    key: 'is_active',
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.is_active ? 'success' : 'default' },
        () => (row.is_active ? 'Active' : 'Inactive'),
      ),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Variant) =>
            h(NSpace, { justify: 'end' }, () => [
              h(NButton, { size: 'small', onClick: () => openVariant(row) }, () => 'Edit'),
              h(
                NButton,
                {
                  size: 'small',
                  type: 'error',
                  ghost: true,
                  disabled: (item.value?.variants?.length ?? 0) <= 1,
                  onClick: () => removeVariant(row),
                },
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
    :title="isNew ? 'New item' : (item?.name ?? 'Item')"
    :subtitle="isNew ? 'Add a product to the catalog.' : undefined"
  >
    <template #actions>
      <NButton @click="router.push({ name: 'items' })">Back to items</NButton>
      <NButton v-if="!isNew && canManage" type="error" ghost @click="removeItem"
        >Delete item</NButton
      >
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="8" />

  <template v-else>
    <NAlert v-if="!canManage" type="info" style="margin-bottom: 16px"
      >You can view this item but not change it.</NAlert
    >

    <NGrid cols="1 l:3" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi span="1 l:2">
        <NCard title="Details">
          <FormErrors
            :messages="
              errors.unmatched([
                ...createInline,
                ...comboRows.flatMap((_, r) => [`variants.${r}.price_cents`, `variants.${r}.sku`]),
              ])
            "
          />
          <NForm :disabled="!canManage" @submit.prevent="isNew ? create() : saveDetails()">
            <NGrid cols="1 m:2" responsive="screen" :x-gap="16">
              <NGi span="1 m:2">
                <NFormItem
                  label="Name"
                  :feedback="errors.feedback('name')"
                  :validation-status="errors.status('name')"
                >
                  <NInput
                    v-model:value="form.name"
                    :placeholder="itemNameExample(auth.tenant?.business_type)"
                  />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem
                  label="Category"
                  :feedback="errors.feedback('category_id')"
                  :validation-status="errors.status('category_id')"
                >
                  <NSelect
                    v-model:value="form.category_id"
                    :options="categoryOptions"
                    clearable
                    filterable
                    placeholder="Uncategorised"
                  />
                </NFormItem>
              </NGi>
              <NGi v-if="showUnitType">
                <NFormItem
                  label="Sold by"
                  :feedback="errors.feedback('unit_type')"
                  :validation-status="errors.status('unit_type')"
                >
                  <NRadioGroup v-model:value="form.unit_type">
                    <NRadioButton value="each">Unit</NRadioButton>
                    <NRadioButton value="weight">Weight (kg)</NRadioButton>
                  </NRadioGroup>
                </NFormItem>
              </NGi>
              <NGi span="1 m:2">
                <NFormItem
                  label="Tax rates"
                  :feedback="errors.feedback('tax_rate_ids')"
                  :validation-status="errors.status('tax_rate_ids')"
                >
                  <NSelect
                    v-model:value="form.tax_rate_ids"
                    :options="taxOptions"
                    multiple
                    placeholder="No tax"
                  />
                </NFormItem>
              </NGi>
              <NGi v-if="showModifiers" span="1 m:2">
                <NFormItem
                  label="Add-ons & options"
                  :feedback="
                    errors.feedback('modifier_group_ids') ??
                    'Asked at the till in this order, e.g. Size then Extras.'
                  "
                  :validation-status="errors.status('modifier_group_ids')"
                >
                  <NSelect
                    v-model:value="form.modifier_group_ids"
                    :options="modifierOptions"
                    multiple
                    placeholder="None"
                    data-test="item-modifiers"
                  />
                </NFormItem>
              </NGi>
              <NGi span="1 m:2">
                <NFormItem
                  label="Description"
                  :feedback="errors.feedback('description')"
                  :validation-status="errors.status('description')"
                >
                  <NInput
                    v-model:value="form.description"
                    type="textarea"
                    placeholder="Optional"
                    :autosize="{ minRows: 2, maxRows: 5 }"
                  />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem label="Track stock"
                  ><NSwitch v-model:value="form.track_stock"
                /></NFormItem>
              </NGi>
              <NGi v-if="showExpiry">
                <NFormItem
                  label="Expiry dates"
                  :feedback="
                    errors.feedback('tracks_expiry') ??
                    'Deliveries record expiry dates; tills sell the first-expiring stock first.'
                  "
                  :validation-status="errors.status('tracks_expiry')"
                >
                  <NSwitch
                    v-model:value="form.tracks_expiry"
                    :disabled="!form.track_stock || form.tracks_serials"
                    data-test="tracks-expiry"
                  />
                </NFormItem>
              </NGi>
              <template v-if="showSerials">
                <NGi>
                  <NFormItem
                    label="Serial / IMEI numbers"
                    :feedback="
                      errors.feedback('tracks_serials') ??
                      'Record a serial for every unit received and sold.'
                    "
                    :validation-status="errors.status('tracks_serials')"
                    ><NSwitch
                      v-model:value="form.tracks_serials"
                      :disabled="form.unit_type === 'weight' || !form.track_stock"
                  /></NFormItem>
                </NGi>
                <NGi>
                  <NFormItem
                    label="Warranty (months)"
                    :feedback="errors.feedback('warranty_months') ?? 'Printed on the receipt.'"
                    :validation-status="errors.status('warranty_months')"
                    ><NInputNumber
                      v-model:value="form.warranty_months"
                      :min="1"
                      :max="120"
                      clearable
                      placeholder="No warranty"
                      style="width: 100%"
                  /></NFormItem>
                </NGi>
              </template>
              <NGi>
                <NFormItem label="Active (for sale)"
                  ><NSwitch v-model:value="form.is_active"
                /></NFormItem>
              </NGi>
            </NGrid>

            <template v-if="isNew">
              <h3 class="section-title">Price and variants</h3>
              <NRadioGroup v-model:value="variantMode" style="margin-bottom: 16px">
                <NRadioButton value="single">One price</NRadioButton>
                <NRadioButton value="options">Variants (e.g. size, colour)</NRadioButton>
              </NRadioGroup>

              <NGrid v-if="variantMode === 'single'" cols="1 m:2" responsive="screen" :x-gap="16">
                <NGi>
                  <NFormItem
                    :label="`Price${perKg}`"
                    :feedback="errors.feedback('price_cents')"
                    :validation-status="errors.status('price_cents')"
                  >
                    <MoneyInput v-model="single.price_cents" />
                  </NFormItem>
                </NGi>
                <NGi v-if="retailFields">
                  <NFormItem
                    :label="`Cost${perKg} (optional)`"
                    :feedback="errors.feedback('cost_cents')"
                    :validation-status="errors.status('cost_cents')"
                  >
                    <MoneyInput v-model="single.cost_cents" />
                  </NFormItem>
                </NGi>
                <NGi v-if="retailFields">
                  <NFormItem
                    label="SKU"
                    :feedback="errors.feedback('sku') ?? 'Leave blank to generate one'"
                    :validation-status="errors.status('sku')"
                  >
                    <NInput v-model:value="single.sku" />
                  </NFormItem>
                </NGi>
                <NGi v-if="retailFields">
                  <NFormItem
                    label="Barcodes"
                    :feedback="errors.feedback('barcodes')"
                    :validation-status="errors.status('barcodes')"
                  >
                    <NDynamicTags v-model:value="single.barcodes" />
                  </NFormItem>
                </NGi>
              </NGrid>

              <template v-else>
                <div v-for="(option, i) in options" :key="i" class="option-block">
                  <div class="option-row">
                    <NInput
                      v-model:value="option.name"
                      :placeholder="i === 0 ? 'e.g. Size' : 'e.g. Colour'"
                      style="width: 160px"
                    />
                    <NDynamicTags
                      v-model:value="option.values"
                      :input-props="{ placeholder: 'Type and press Enter' }"
                    >
                      <template #trigger="{ activate, disabled }">
                        <NButton size="small" dashed :disabled="disabled" @click="activate()">
                          + Add
                          {{ option.name.trim() ? option.name.trim().toLowerCase() : 'value' }}
                        </NButton>
                      </template>
                    </NDynamicTags>
                    <NButton
                      v-if="options.length > 1"
                      quaternary
                      size="small"
                      @click="options.splice(i, 1)"
                      >Remove</NButton
                    >
                  </div>
                  <p v-if="!option.values.length" class="muted hint">
                    Add each {{ option.name.trim().toLowerCase() || 'value' }}, e.g.
                    {{ i === 0 ? 'Small, Medium, Large' : 'Red, Blue' }}.
                  </p>
                </div>
                <NButton
                  v-if="options.length < 2"
                  dashed
                  size="small"
                  style="margin-bottom: 16px"
                  @click="options.push({ name: '', values: [] })"
                >
                  + Add another option (e.g. Colour)
                </NButton>

                <template v-if="comboRows.length">
                  <div class="variant-table-head">
                    <span>{{ comboRows.length }} variant(s): set a price for each</span>
                    <NButton
                      v-if="comboRows.length > 1"
                      size="small"
                      quaternary
                      type="primary"
                      :disabled="comboRows[0]!.fields.price_cents === null"
                      @click="applyFirstToAll"
                      >Use first price for all</NButton
                    >
                  </div>
                  <table class="variant-table">
                    <thead>
                      <tr>
                        <th>Variant</th>
                        <th>Price{{ perKg }}</th>
                        <th v-if="retailFields">Cost{{ perKg }} (optional)</th>
                        <th v-if="retailFields">SKU (optional)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, r) in comboRows" :key="row.key">
                        <td class="variant-name">{{ row.name }}</td>
                        <td>
                          <NFormItem
                            :show-label="false"
                            :show-feedback="!!errors.feedback(`variants.${r}.price_cents`)"
                            :feedback="errors.feedback(`variants.${r}.price_cents`)"
                            :validation-status="errors.status(`variants.${r}.price_cents`)"
                          >
                            <MoneyInput v-model="row.fields.price_cents" />
                          </NFormItem>
                        </td>
                        <td v-if="retailFields">
                          <NFormItem :show-label="false" :show-feedback="false">
                            <MoneyInput v-model="row.fields.cost_cents" />
                          </NFormItem>
                        </td>
                        <td v-if="retailFields">
                          <NFormItem
                            :show-label="false"
                            :show-feedback="!!errors.feedback(`variants.${r}.sku`)"
                            :feedback="errors.feedback(`variants.${r}.sku`)"
                            :validation-status="errors.status(`variants.${r}.sku`)"
                          >
                            <NInput v-model:value="row.fields.sku" placeholder="Auto" />
                          </NFormItem>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p v-if="retailFields" class="muted hint">
                    You can add barcodes to each variant after saving.
                  </p>
                </template>
                <p v-else class="muted">Add at least one value above to set prices.</p>
              </template>
            </template>

            <NSpace v-if="canManage" justify="end">
              <NButton
                type="primary"
                attr-type="submit"
                :loading="saving"
                :disabled="
                  !form.name.trim() ||
                  (isNew && variantMode === 'single' && single.price_cents === null) ||
                  (isNew &&
                    variantMode === 'options' &&
                    (comboRows.length === 0 || combosMissingPrice > 0))
                "
              >
                {{ isNew ? 'Create item' : 'Save details' }}
              </NButton>
            </NSpace>
          </NForm>
        </NCard>
      </NGi>

      <NGi v-if="!isNew && item">
        <NCard title="Image">
          <NImage
            v-if="item.image_url"
            :src="item.image_url"
            width="100%"
            object-fit="cover"
            style="border-radius: 8px; margin-bottom: 12px"
          />
          <NEmpty v-else description="No image" style="margin-bottom: 12px" />
          <NSpace v-if="canManage">
            <NUpload
              :show-file-list="false"
              accept="image/jpeg,image/png,image/webp"
              :custom-request="uploadImage"
            >
              <NButton :loading="uploading">{{ item.image_url ? 'Replace' : 'Upload' }}</NButton>
            </NUpload>
            <NButton v-if="item.image_url" quaternary @click="removeImage">Remove</NButton>
          </NSpace>
          <p class="muted" style="font-size: 12px">
            JPG, PNG or WebP, up to 10 MB. Saved as a 400 px square (centre cropped).
          </p>
        </NCard>
      </NGi>
    </NGrid>

    <VariantStockGrid v-if="!isNew && item && auth.hasFeature('size_grid')" :item="item" />
    <NCard v-if="!isNew && item" title="Variants" style="margin-top: 16px">
      <template #header-extra>
        <NSpace v-if="canManage">
          <NButton size="small" @click="openGenerate">Generate from options</NButton>
          <NButton size="small" type="primary" @click="openVariant(null)">Add variant</NButton>
        </NSpace>
      </template>
      <NDataTable
        :columns="variantColumns"
        :data="item.variants ?? []"
        :bordered="false"
        :scroll-x="820"
      />
    </NCard>
    <NCard
      v-if="!isNew && item && showRecipes"
      title="Recipe"
      style="margin-top: 16px"
      data-test="recipes"
    >
      <p class="muted" style="margin-top: 0">
        What one of this dish uses up. Selling it takes these from the selling branch's ingredient
        stock. Add-ons can have their own recipes (Catalog → Add-ons).
      </p>
      <div v-for="r in recipes" :key="r.variant_id" class="recipe-block">
        <h4 v-if="recipes.length > 1" style="margin: 8px 0">{{ r.name }}</h4>
        <RecipeEditor
          :recipe="r"
          :price-cents="r.price_cents"
          :readonly="!canManage"
          :saving="savingRecipe === r.variant_id"
          @save="saveRecipe([r.variant_id], $event)"
        >
          <template v-if="recipes.length > 1" #actions="{ lines, valid }">
            <NButton
              size="small"
              :disabled="!valid"
              @click="
                saveRecipe(
                  recipes.map((x) => x.variant_id),
                  lines,
                )
              "
              >Use for all variants</NButton
            >
          </template>
        </RecipeEditor>
      </div>
    </NCard>
  </template>

  <!-- Add / edit variant -->
  <NModal
    v-model:show="showVariant"
    preset="card"
    :title="editingVariant ? 'Edit variant' : 'Add variant'"
    style="max-width: 520px"
  >
    <FormErrors
      :messages="variantErrors.unmatched(['name', 'sku', 'price_cents', 'cost_cents', 'barcodes'])"
    />
    <NForm @submit.prevent="saveVariant">
      <NFormItem
        label="Name"
        :feedback="variantErrors.feedback('name')"
        :validation-status="variantErrors.status('name')"
      >
        <NInput v-model:value="variantForm.name" placeholder="e.g. Large" />
      </NFormItem>
      <NFormItem
        v-if="retailFields"
        label="SKU"
        :feedback="variantErrors.feedback('sku') ?? 'Leave blank to generate one'"
        :validation-status="variantErrors.status('sku')"
      >
        <NInput v-model:value="variantForm.sku" />
      </NFormItem>
      <NFormItem
        :label="multiPrice && editingVariant ? 'Current price' : `Price${perKg}`"
        :feedback="
          variantErrors.feedback('price_cents') ??
          (multiPrice && editingVariant ? 'New stock is received at this price.' : undefined)
        "
        :validation-status="variantErrors.status('price_cents')"
      >
        <MoneyInput v-model="variantForm.price_cents" />
      </NFormItem>
      <NFormItem
        v-if="askOldStock"
        label="Stock already held"
        :show-feedback="false"
        data-test="variant-old-stock"
      >
        <NRadioGroup v-model:value="variantForm.oldStock">
          <NSpace vertical :size="4">
            <NRadio value="reprice"
              >Change all to {{ formatMoney(variantForm.price_cents) }}</NRadio
            >
            <NRadio value="keep"
              >Keep at {{ formatMoney(editingVariant?.price_cents) }} (the till asks which
              price)</NRadio
            >
          </NSpace>
        </NRadioGroup>
      </NFormItem>
      <div v-if="multiPrice && variantPrices.length" class="prices" data-test="prices-in-stock">
        <div class="prices__title">Prices in stock</div>
        <div v-for="store in variantPriceStores" :key="store">
          <div v-if="variantPriceStores.length > 1" class="muted prices__store">{{ store }}</div>
          <div
            v-for="row in variantPrices.filter((r) => r.store === store)"
            :key="priceKey(row)"
            class="prices__row"
          >
            <span class="prices__price">{{ formatMoney(row.price_cents) }}</span>
            <span class="muted"
              >{{ formatQuantity(row.quantity) }} left{{
                row.current ? ' · current price' : ` · received ${formatDate(row.received_at)}`
              }}</span
            >
            <template v-if="!row.current && canManage">
              <template v-if="repricing.key === priceKey(row)">
                <div style="width: 120px"><MoneyInput v-model="repricing.to" /></div>
                <NButton
                  size="tiny"
                  type="primary"
                  :loading="repricing.busy"
                  :disabled="repricing.to === null"
                  @click="repriceOld(row, repricing.to)"
                  >Save</NButton
                >
                <NButton size="tiny" quaternary @click="repricing.key = ''">Cancel</NButton>
              </template>
              <template v-else>
                <NButton
                  size="tiny"
                  quaternary
                  @click="((repricing.key = priceKey(row)), (repricing.to = row.price_cents))"
                  >Edit</NButton
                >
                <NButton
                  size="tiny"
                  quaternary
                  type="primary"
                  :loading="repricing.busy"
                  @click="repriceOld(row, editingVariant?.price_cents ?? null)"
                  >Merge into {{ formatMoney(editingVariant?.price_cents) }}</NButton
                >
              </template>
            </template>
          </div>
          <div
            v-if="
              variantPriceStores.length > 1 &&
              variantPrices.filter((r) => r.store === store).length > 1
            "
            class="prices__row prices__total"
          >
            <span class="prices__price">Total</span>
            <span>{{ formatQuantity(storeTotal(store)) }}</span>
          </div>
        </div>
        <div
          v-if="variantPrices.length > 1"
          class="prices__row prices__total"
          data-test="prices-total"
        >
          <span class="prices__price">{{
            variantPriceStores.length > 1 ? 'All stores' : 'Total'
          }}</span>
          <span>{{ formatQuantity(pricesTotal) }} in stock</span>
        </div>
      </div>
      <NFormItem
        v-if="retailFields"
        :label="`Cost${perKg} (optional)`"
        :feedback="variantErrors.feedback('cost_cents')"
        :validation-status="variantErrors.status('cost_cents')"
      >
        <MoneyInput v-model="variantForm.cost_cents" />
      </NFormItem>
      <NFormItem v-if="!editingVariant && retailFields" label="Barcodes">
        <NDynamicTags v-model:value="variantForm.barcodes" />
      </NFormItem>
      <NFormItem label="Active"><NSwitch v-model:value="variantForm.is_active" /></NFormItem>
      <NSpace justify="end">
        <NButton @click="showVariant = false">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="savingVariant"
          :disabled="!variantForm.name.trim() || variantForm.price_cents === null"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>

  <!-- Generate variants -->
  <NModal
    v-model:show="showGenerate"
    preset="card"
    title="Generate variants"
    style="max-width: 600px"
  >
    <p class="muted" style="margin-top: 0">Combinations that already exist are skipped.</p>
    <FormErrors :messages="generateErrors.unmatched([])" />
    <div v-for="(option, i) in generateOptions" :key="i" class="option-row">
      <NInput v-model:value="option.name" placeholder="Option name" style="width: 160px" />
      <NDynamicTags v-model:value="option.values" />
      <NButton
        v-if="generateOptions.length > 1"
        quaternary
        size="small"
        @click="generateOptions.splice(i, 1)"
        >Remove</NButton
      >
    </div>
    <NButton
      v-if="generateOptions.length < 2"
      dashed
      size="small"
      style="margin-bottom: 16px"
      @click="generateOptions.push({ name: '', values: [] })"
    >
      + Add a second option
    </NButton>
    <NGrid :cols="retailFields ? 2 : 1" :x-gap="16">
      <NGi
        ><NFormItem :label="`Price${perKg}`"
          ><MoneyInput v-model="generatePrice.price_cents" /></NFormItem
      ></NGi>
      <NGi v-if="retailFields"
        ><NFormItem :label="`Cost${perKg} (optional)`"
          ><MoneyInput v-model="generatePrice.cost_cents" /></NFormItem
      ></NGi>
    </NGrid>
    <NSpace justify="end">
      <NButton @click="showGenerate = false">Cancel</NButton>
      <NButton
        type="primary"
        :loading="generating"
        :disabled="generatePrice.price_cents === null"
        @click="generate"
        >Generate</NButton
      >
    </NSpace>
  </NModal>

  <!-- Add barcode -->
  <NModal
    v-model:show="showBarcode"
    preset="card"
    :title="`Add barcode · ${barcodeVariant?.name ?? ''}`"
    style="max-width: 460px"
  >
    <FormErrors :messages="barcodeErrors.unmatched(['barcode', 'type'])" />
    <NForm @submit.prevent="saveBarcode">
      <NFormItem
        label="Barcode"
        :feedback="
          barcodeErrors.feedback('barcode') ?? 'Leave blank to generate an in-store EAN-13'
        "
        :validation-status="barcodeErrors.status('barcode')"
      >
        <NInput v-model:value="barcodeForm.barcode" placeholder="Scan or type" />
      </NFormItem>
      <NFormItem
        label="Type"
        :feedback="barcodeErrors.feedback('type')"
        :validation-status="barcodeErrors.status('type')"
      >
        <NSelect
          v-model:value="barcodeForm.type"
          clearable
          placeholder="Detect automatically"
          :options="[
            { label: 'EAN-13', value: 'ean13' },
            { label: 'UPC-A', value: 'upca' },
            { label: 'Code 128', value: 'code128' },
            { label: 'Custom (e.g. scale item code)', value: 'custom' },
          ]"
        />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="showBarcode = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="savingBarcode">{{
          barcodeForm.barcode.trim() ? 'Add' : 'Generate'
        }}</NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>

<style scoped>
.section-title {
  margin: 8px 0 12px;
  font-size: 15px;
  font-weight: 600;
}
.prices {
  margin: 4px 0 20px;
  padding: 10px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}
.prices__title {
  font-weight: 600;
  margin-bottom: 6px;
}
.prices__store {
  font-size: 12px;
  margin-top: 6px;
}
.prices__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 3px 0;
}
.prices__price {
  min-width: 80px;
  font-weight: 500;
}
.prices__total {
  border-top: 1px solid #e5e7eb;
  margin-top: 4px;
  padding-top: 6px;
  font-weight: 600;
}
.option-block {
  margin-bottom: 4px;
}
.hint {
  margin: -4px 0 12px;
  font-size: 12px;
}
.variant-table-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0;
  font-weight: 500;
}
.variant-table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 8px;
}
.variant-table th {
  text-align: left;
  font-weight: 500;
  font-size: 13px;
  padding: 0 8px 6px 0;
}
.variant-table td {
  padding: 0 8px 4px 0;
  vertical-align: top;
}
.variant-table td :deep(.n-form-item) {
  --n-blank-height: 34px;
}
.variant-name {
  padding-top: 7px !important;
  white-space: nowrap;
}
.option-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
</style>
