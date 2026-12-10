<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NCheckbox,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSkeleton,
  NSpace,
  NTag,
  type SelectOption,
} from 'naive-ui'
import { useDebounceFn } from '@vueuse/core'
import { purchaseOrdersApi, suppliersApi, type ReceiveLineInput } from '@/api/endpoints'
import type { BaseUnit, OldStockChoice, PurchaseOrder } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import SellingPriceInput from '@/components/SellingPriceInput.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { packLabel, perBaseCost, quantityCost, unitLabel } from '@/lib/ingredients'
import { formatMoney, formatQuantity, roundQuantity } from '@/lib/money'
import { PO_STATUS } from '@/lib/purchasing'
import { deliveryPrice, pricesApply } from '@/lib/stockPrices'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Create or edit a purchase order, send it, and receive deliveries against it. */
const props = defineProps<{ id?: string }>()
const auth = useAuthStore()
const router = useRouter()
const canManage = computed(() => auth.can('purchasing.manage'))

const po = ref<PurchaseOrder | null>(null)
const loading = ref(!!props.id)
const saving = ref(false)
const errors = useFormErrors()

interface Line {
  key: number
  variantId: string | null
  label: string | null
  unitType: 'each' | 'weight'
  quantity: number | null
  costCents: number | null
  /** Ingredients: stock unit, purchase pack, and whether this line is in packs. */
  baseUnit: BaseUnit | null
  packName: string | null
  packSize: string | null
  inPacks: boolean
}
let nextKey = 1
const newLine = (): Line => ({
  key: nextKey++,
  variantId: null,
  label: null,
  unitType: 'each',
  quantity: null,
  costCents: null,
  baseUnit: null,
  packName: null,
  packSize: null,
  inPacks: false,
})
const form = reactive({
  supplierId: null as string | null,
  storeId: auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : (null as string | null),
  expectedOn: null as string | null,
  notes: '',
  lines: [newLine()] as Line[],
})
const editable = computed(
  () => canManage.value && (!po.value || ['draft', 'ordered'].includes(po.value.status)),
)

// Suppliers (remote search).
const supplierOptions = ref<SelectOption[]>([])
const searchSuppliers = useDebounceFn(async (q: string) => {
  try {
    supplierOptions.value = (await suppliersApi.list({ q, limit: 30 })).data.map((s) => ({
      label: s.name,
      value: s.id,
    }))
  } catch (e) {
    notifyError(e)
  }
}, 250)

function onPick(line: Line, v: PickedVariant | null): void {
  line.label = v?.label ?? null
  line.unitType = v?.unitType ?? 'each'
  line.baseUnit = v?.baseUnit ?? null
  line.packName = v?.packName ?? null
  line.packSize = v?.packSize ?? null
  // Ingredients with a purchase pack are ordered in packs by default.
  line.inPacks = !!line.packSize
  if (line.costCents === null && v?.costCents != null) {
    line.costCents = line.inPacks ? quantityCost(line.packSize!, v.costCents) : v.costCents
  }
}

/** Switching between packs and base units converts the cost typed so far. */
function togglePacks(line: Line, on: boolean): void {
  if (line.packSize && line.costCents !== null) {
    line.costCents = on
      ? quantityCost(line.packSize, line.costCents)
      : perBaseCost(line.costCents, line.packSize)
  }
  line.inPacks = on
}

/** The unit a line's quantity is in: its pack, or the ingredient's base unit. */
const unitOf = (l: Line): string => (l.inPacks ? (l.packName ?? '') : unitLabel(l.baseUnit))

const qty = (l: Line) => roundQuantity(l.quantity ?? 0, l.unitType, l.baseUnit)
const total = computed(() =>
  form.lines.reduce((s, l) => s + Math.round(qty(l) * (l.costCents ?? 0)), 0),
)
const ready = computed(
  () => !!form.supplierId && !!form.storeId && form.lines.every((l) => l.variantId && qty(l) > 0),
)

function fill(p: PurchaseOrder): void {
  po.value = p
  form.supplierId = p.supplier?.id ?? null
  supplierOptions.value = p.supplier ? [{ label: p.supplier.name, value: p.supplier.id }] : []
  form.storeId = p.store_id
  form.expectedOn = p.expected_on
  form.notes = p.notes ?? ''
  form.lines = (p.lines ?? []).map((l) => ({
    key: nextKey++,
    variantId: l.variant_id,
    label: `${l.name} · ${l.sku}`,
    unitType: l.unit_type ?? 'each',
    quantity: Number(l.quantity),
    costCents: l.unit_cost_cents,
    baseUnit: l.base_unit ?? null,
    packName: (l.in_packs ? l.pack_name : l.item_pack_name) ?? null,
    packSize: (l.in_packs ? l.pack_size : l.item_pack_size) ?? null,
    inPacks: !!l.in_packs,
  }))
}

onMounted(async () => {
  try {
    if (props.id) fill(await purchaseOrdersApi.get(props.id))
    else void searchSuppliers('')
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})
watch(
  () => props.id,
  async (id) => {
    if (id && id !== po.value?.id) fill(await purchaseOrdersApi.get(id))
  },
)

async function save(): Promise<void> {
  if (!form.supplierId || !form.storeId) return
  saving.value = true
  errors.clear()
  const body = {
    supplier_id: form.supplierId,
    expected_on: form.expectedOn,
    notes: form.notes.trim() || null,
    lines: form.lines.map((l) => ({
      variant_id: l.variantId!,
      quantity: qty(l),
      unit_cost_cents: l.costCents,
      ...(l.inPacks ? { in_packs: true } : {}),
    })),
  }
  try {
    const saved = po.value
      ? await purchaseOrdersApi.update(po.value.id, body)
      : await purchaseOrdersApi.create({ ...body, store_id: form.storeId })
    fill(saved)
    notifySuccess(`${saved.number} saved`)
    if (!props.id) await router.replace({ name: 'purchase-order-edit', params: { id: saved.id } })
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function act(action: 'order' | 'close' | 'cancel'): Promise<void> {
  if (!po.value) return
  const ask = {
    order: null,
    close: {
      title: `Close ${po.value.number}?`,
      content: 'Stop waiting for the items not delivered yet.',
      positiveText: 'Close order',
    },
    cancel: {
      title: `Cancel ${po.value.number}?`,
      content: 'Nothing has been received on it.',
      positiveText: 'Cancel order',
    },
  }[action]
  if (ask && !(await confirmAction({ ...ask, negativeText: 'Back' }))) return
  try {
    fill(await purchaseOrdersApi.act(po.value.id, action))
    notifySuccess(
      action === 'order'
        ? 'Marked as ordered'
        : action === 'close'
          ? 'Order closed'
          : 'Order cancelled',
    )
  } catch (e) {
    notifyError(e)
  }
}

function print(): void {
  if (po.value)
    window.open(
      router.resolve({ name: 'purchase-order-print', params: { id: po.value.id } }).href,
      '_blank',
    )
}

// ---- Receiving ----
interface Incoming {
  lineId: string
  name: string
  outstanding: string
  /** Pack or base unit the quantity is in (ingredients). */
  unit: string
  tracksSerials: boolean
  tracksExpiry: boolean
  quantity: number | null
  serials: string
  expiresOn: string | null
  batchNo: string
  /** multi_price: the selling price now, the one this delivery brings, and the old stock's fate. */
  canReprice: boolean
  currentPrice: number | null
  priceCents: number | null
  oldStock: OldStockChoice
}
const showReceive = ref(false)
const incoming = ref<Incoming[]>([])
const receiving = ref(false)
const receiveErrors = useFormErrors()
const canReceive = computed(
  () =>
    auth.can('stock.manage') &&
    !!po.value &&
    ['draft', 'ordered', 'partial'].includes(po.value.status),
)

function openReceive(): void {
  incoming.value = (po.value?.lines ?? []).map((l) => ({
    lineId: l.id,
    name: l.name ?? '',
    outstanding: l.outstanding,
    unit: l.in_packs
      ? packLabel(l.pack_name, l.pack_size, l.base_unit)
      : unitLabel(l.base_unit ?? null),
    tracksSerials: l.tracks_serials,
    tracksExpiry: l.tracks_expiry,
    quantity: l.tracks_serials ? null : Number(l.outstanding) || null,
    serials: '',
    expiresOn: null,
    batchNo: '',
    canReprice: pricesApply(auth.hasFeature('multi_price'), l) && l.price_cents !== null,
    currentPrice: l.price_cents,
    priceCents: l.price_cents,
    oldStock: 'keep',
  }))
  receiveErrors.clear()
  showReceive.value = true
}
const serialsOf = (i: Incoming) =>
  i.serials
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
const inQty = (i: Incoming) => (i.tracksSerials ? serialsOf(i).length : (i.quantity ?? 0))

async function receive(): Promise<void> {
  if (!po.value) return
  receiving.value = true
  receiveErrors.clear()
  const lines: ReceiveLineInput[] = incoming.value
    .filter((i) => inQty(i) > 0)
    .map((i) => ({
      line_id: i.lineId,
      quantity: inQty(i),
      ...(i.tracksSerials ? { serials: serialsOf(i) } : {}),
      ...(i.tracksExpiry ? { expires_on: i.expiresOn, batch_no: i.batchNo.trim() || null } : {}),
      ...(i.canReprice ? deliveryPrice(i.currentPrice, i.priceCents, i.oldStock) : {}),
    }))
  try {
    fill(await purchaseOrdersApi.receive(po.value.id, { lines }))
    showReceive.value = false
    notifySuccess('Delivery received into stock')
  } catch (e) {
    receiveErrors.handle(e)
  } finally {
    receiving.value = false
  }
}
</script>

<template>
  <PageHeader
    :title="po ? `Purchase order ${po.number}` : 'New purchase order'"
    :subtitle="
      po ? `${po.supplier?.name ?? ''} · ${po.store_name ?? ''}` : 'Order stock from a supplier.'
    "
  >
    <template #actions>
      <NSpace>
        <NButton @click="router.push({ name: 'purchase-orders' })">All orders</NButton>
        <NButton v-if="po" @click="print">Print / PDF</NButton>
        <NButton
          v-if="po && po.status === 'draft' && canManage"
          data-test="po-order"
          @click="act('order')"
          >Mark as ordered</NButton
        >
        <NButton v-if="canReceive" type="primary" data-test="po-receive" @click="openReceive"
          >Receive delivery</NButton
        >
        <NButton v-if="po && po.status === 'partial' && canManage" @click="act('close')"
          >Close</NButton
        >
        <NButton
          v-if="po && ['draft', 'ordered'].includes(po.status) && canManage"
          type="error"
          ghost
          @click="act('cancel')"
          >Cancel</NButton
        >
      </NSpace>
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="6" />
  <template v-else>
    <NAlert
      v-if="po"
      :type="PO_STATUS[po.status].type === 'error' ? 'error' : 'info'"
      style="margin-bottom: 16px"
    >
      <NTag
        size="small"
        :bordered="false"
        :type="PO_STATUS[po.status].type"
        data-test="po-status"
        >{{ PO_STATUS[po.status].label }}</NTag
      >
    </NAlert>
    <NCard>
      <FormErrors
        :messages="errors.unmatched(['supplier_id', 'store_id', 'expected_on', 'notes'])"
      />
      <NForm :disabled="!editable" @submit.prevent="save">
        <NSpace :size="16" :wrap="true">
          <NFormItem
            label="Supplier"
            :feedback="errors.feedback('supplier_id')"
            :validation-status="errors.status('supplier_id')"
            style="min-width: 280px"
          >
            <NSelect
              v-model:value="form.supplierId"
              :options="supplierOptions"
              filterable
              remote
              placeholder="Search suppliers"
              data-test="po-supplier"
              @search="searchSuppliers"
            />
          </NFormItem>
          <NFormItem label="Deliver to" style="min-width: 220px">
            <StoreSelect v-model="form.storeId" :disabled="!!po" />
          </NFormItem>
          <NFormItem label="Expected on">
            <NDatePicker
              v-model:formatted-value="form.expectedOn"
              value-format="yyyy-MM-dd"
              type="date"
              clearable
            />
          </NFormItem>
        </NSpace>

        <div class="lines">
          <div class="head">
            <span>Item</span><span>Ordered</span><span>Unit cost</span
            ><span v-if="po">Received</span><span class="r">Total</span><span />
          </div>
          <div v-for="(line, i) in form.lines" :key="line.key" class="row">
            <VariantPicker
              v-model="line.variantId"
              :initial-label="line.label"
              :disabled="!editable"
              @pick="onPick(line, $event)"
            />
            <div class="qty">
              <NInputNumber v-model:value="line.quantity" :min="0" :show-button="false">
                <template v-if="unitOf(line)" #suffix>{{ unitOf(line) }}</template>
              </NInputNumber>
              <NCheckbox
                v-if="line.packSize && editable"
                size="small"
                :checked="line.inPacks"
                @update:checked="togglePacks(line, $event)"
                >{{ packLabel(line.packName, line.packSize, line.baseUnit) }}</NCheckbox
              >
            </div>
            <MoneyInput v-model="line.costCents" :disabled="!editable" />
            <span v-if="po" class="muted">{{
              formatQuantity(po.lines?.[i]?.received_quantity ?? '0')
            }}</span>
            <span class="r numeric">{{
              formatMoney(Math.round(qty(line) * (line.costCents ?? 0)))
            }}</span>
            <NButton
              quaternary
              size="small"
              :disabled="form.lines.length === 1 || !editable"
              @click="form.lines.splice(i, 1)"
              >Remove</NButton
            >
          </div>
          <NButton
            v-if="editable"
            dashed
            size="small"
            data-test="po-add-line"
            @click="form.lines.push(newLine())"
            >+ Add item</NButton
          >
        </div>
        <div class="foot">
          <NFormItem label="Notes for the supplier" style="flex: 1">
            <NInput
              v-model:value="form.notes"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
            />
          </NFormItem>
          <div class="total">
            Total <strong>{{ formatMoney(total) }}</strong>
          </div>
        </div>
        <NSpace v-if="editable" justify="end">
          <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!ready"
            >Save</NButton
          >
        </NSpace>
      </NForm>
    </NCard>
  </template>

  <NModal
    v-model:show="showReceive"
    preset="card"
    title="Receive delivery"
    style="max-width: 760px"
  >
    <FormErrors :messages="receiveErrors.unmatched([])" />
    <p class="muted" style="margin-top: 0">
      Enter what arrived. Anything not delivered stays outstanding.
    </p>
    <div v-for="(i, n) in incoming" :key="i.lineId" class="rec">
      <div class="rec__name">
        {{ i.name }}
        <span class="muted">· {{ formatQuantity(i.outstanding) }} {{ i.unit }} outstanding</span>
      </div>
      <NSpace align="center">
        <NInputNumber
          v-if="!i.tracksSerials"
          v-model:value="i.quantity"
          :min="0"
          :show-button="false"
          style="width: 120px"
          :data-test="`rec-qty-${n}`"
        />
        <template v-if="i.tracksExpiry">
          <NDatePicker
            v-model:formatted-value="i.expiresOn"
            value-format="yyyy-MM-dd"
            type="date"
            placeholder="Expires on"
          />
          <NInput v-model:value="i.batchNo" placeholder="Batch no." style="width: 130px" />
        </template>
        <template v-if="i.canReprice">
          <span class="muted">Selling price</span>
          <SellingPriceInput
            v-model="i.priceCents"
            v-model:old-stock="i.oldStock"
            :current-cents="i.currentPrice"
          />
        </template>
      </NSpace>
      <NInput
        v-if="i.tracksSerials"
        v-model:value="i.serials"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 6 }"
        placeholder="Serial / IMEI numbers, one per line"
      />
      <div
        v-if="
          receiveErrors.feedback(`lines.${n}.expires_on`) ||
          receiveErrors.feedback(`lines.${n}.serials`) ||
          receiveErrors.feedback(`lines.${n}.price_cents`)
        "
        class="err"
      >
        {{
          receiveErrors.feedback(`lines.${n}.expires_on`) ??
          receiveErrors.feedback(`lines.${n}.serials`) ??
          receiveErrors.feedback(`lines.${n}.price_cents`)
        }}
      </div>
    </div>
    <NSpace justify="end" style="margin-top: 16px">
      <NButton @click="showReceive = false">Cancel</NButton>
      <NButton
        type="primary"
        :loading="receiving"
        :disabled="!incoming.some((i) => inQty(i) > 0)"
        data-test="rec-save"
        @click="receive"
        >Receive into stock</NButton
      >
    </NSpace>
  </NModal>
</template>

<style scoped>
.lines {
  margin: 8px 0 16px;
}
.qty {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.head,
.row {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) 130px 150px 90px 130px 80px;
  gap: 10px;
  align-items: center;
}
.head {
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 6px;
}
.row {
  margin-bottom: 8px;
}
.r {
  text-align: right;
}
.foot {
  display: flex;
  gap: 24px;
  align-items: flex-start;
}
.total {
  font-size: 18px;
  padding-top: 28px;
  white-space: nowrap;
}
.rec {
  padding: 10px 0;
  border-bottom: 1px solid #f3f4f6;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rec__name {
  font-weight: 600;
}
.err {
  color: #d03050;
  font-size: 12px;
}
</style>
