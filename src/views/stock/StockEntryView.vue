<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NCheckbox,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSpace,
} from 'naive-ui'
import { batchesApi, stockApi } from '@/api/endpoints'
import type { OldStockChoice, StockBatch } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import SellingPriceInput from '@/components/SellingPriceInput.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import {
  formatUnitQuantity,
  packLabel,
  packsToBase,
  perBaseCost,
  quantityCost,
  unitLabel,
} from '@/lib/ingredients'
import { roundQuantity } from '@/lib/money'
import { deliveryPrice, pricesApply } from '@/lib/stockPrices'
import { useAuthStore } from '@/stores/auth'
import { notifySuccess } from '@/ui/feedback'

/** Receiving a delivery, or adjusting stock for damage or a count correction. */
const props = defineProps<{ mode: 'receive' | 'adjust' }>()

const auth = useAuthStore()
const router = useRouter()
const receiving = computed(() => props.mode === 'receive')

interface Line {
  key: number
  variantId: string | null
  variant: PickedVariant | null
  quantity: number | null
  /** Adjust only: add to or remove from stock. */
  direction: 'add' | 'remove'
  unitCostCents: number | null
  /** Serial-tracked items: one serial per line of text; the quantity is their count. */
  serialsText: string
  /** Expiry-tracked items: the stock's expiry date and batch number (stock coming in)... */
  expiresOn: string | null
  batchNo: string
  /** ...or the batch it is taken out of (else the first-expiring one). */
  batchId: string | null
  batches: StockBatch[]
  /** Receiving (multi_price): this stock's selling price, and what happens to stock already held. */
  priceCents: number | null
  oldStock: OldStockChoice
  /** Receiving an ingredient in its purchase pack: quantity and cost are per pack. */
  inPacks: boolean
}

let nextKey = 1
const newLine = (): Line => ({
  key: nextKey++,
  variantId: null,
  variant: null,
  quantity: null,
  direction: 'remove',
  unitCostCents: null,
  serialsText: '',
  expiresOn: null,
  batchNo: '',
  batchId: null,
  batches: [],
  priceCents: null,
  oldStock: 'keep',
  inPacks: false,
})

const form = reactive({
  storeId: auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : (null as string | null),
  reason: 'damage' as 'damage' | 'correction',
  note: '',
  lines: [newLine()] as Line[],
})
const saving = ref(false)
const errors = useFormErrors()

/** Serial errors come back per line (`lines.0.serials`) or per serial (`lines.0.serials.2`). */
const serialFields = computed(() =>
  form.lines.flatMap((l, i) => [
    `lines.${i}.expires_on`,
    `lines.${i}.batch_id`,
    `lines.${i}.serials`,
    ...serialsOf(l).map((_, j) => `lines.${i}.serials.${j}`),
  ]),
)
function serialError(i: number): string | undefined {
  const line = form.lines[i]
  if (!line) return undefined
  const keys = [`lines.${i}.serials`, ...serialsOf(line).map((_, j) => `lines.${i}.serials.${j}`)]
  return keys.map((k) => errors.feedback(k)).find(Boolean) ?? undefined
}

function onPick(line: Line, variant: PickedVariant | null): void {
  line.variant = variant
  line.batchId = null
  line.batches = []
  if (variant?.tracksExpiry && !receiving.value && form.storeId)
    void batchesApi
      .list({ store_id: form.storeId, variant_id: variant.id })
      .then((b) => (line.batches = b))
      .catch(() => {})
  if (receiving.value && variant?.costCents != null && line.unitCostCents === null) {
    line.unitCostCents = variant.costCents
  }
  line.priceCents = variant?.priceCents ?? null
  line.oldStock = 'keep'
  line.inPacks = false
}

/** Receiving an ingredient that has a purchase pack: it can be entered in packs. */
const packable = (line: Line): boolean => receiving.value && !!line.variant?.packSize
const inPacks = (line: Line): boolean => packable(line) && line.inPacks

/** Switching to packs and back converts the cost typed so far. */
function togglePacks(line: Line, on: boolean): void {
  const size = line.variant?.packSize
  if (size && line.unitCostCents !== null) {
    line.unitCostCents = on
      ? quantityCost(size, line.unitCostCents)
      : perBaseCost(line.unitCostCents, size)
  }
  line.inPacks = on
}

const unitPlaceholder = (line: Line): string =>
  inPacks(line)
    ? (line.variant?.packName ?? 'Packs')
    : line.variant?.baseUnit
      ? unitLabel(line.variant.baseUnit)
      : line.variant?.unitType === 'weight'
        ? 'kg'
        : 'Qty'

/** Serials typed or scanned into the box, one per line (commas also separate). */
const serialsOf = (line: Line): string[] =>
  line.serialsText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)

const tracksSerials = (line: Line): boolean => !!line.variant?.tracksSerials

/** Quantity as sent to the API (number inputs don't round while typing). */
const qty = (line: Line): number =>
  tracksSerials(line)
    ? serialsOf(line).length
    : roundQuantity(line.quantity ?? 0, line.variant?.unitType, line.variant?.baseUnit)

/** What the API receives: packs become base units, a pack's cost a cost per base unit. */
const baseQty = (line: Line): number =>
  inPacks(line) ? Number(packsToBase(qty(line), line.variant!.packSize!)) : qty(line)
const baseCost = (line: Line): number | null =>
  inPacks(line) && line.unitCostCents !== null
    ? perBaseCost(line.unitCostCents, line.variant!.packSize!)
    : line.unitCostCents

/** Receiving: the selling price can change with the delivery (multi_price). */
const sellingPrice = (line: Line): boolean =>
  receiving.value &&
  !!line.variant &&
  pricesApply(auth.hasFeature('multi_price'), {
    unit_type: line.variant.unitType,
    tracks_serials: line.variant.tracksSerials,
  })
const priceFor = (line: Line) =>
  sellingPrice(line) ? deliveryPrice(line.variant?.priceCents, line.priceCents, line.oldStock) : {}

const serialsFor = (line: Line) => (tracksSerials(line) ? { serials: serialsOf(line) } : {})
const tracksExpiry = (line: Line): boolean => !!line.variant?.tracksExpiry
/** Stock coming in: a delivery, or a correction that adds. */
const adding = (line: Line): boolean =>
  receiving.value || (form.reason === 'correction' && line.direction === 'add')
const expiryFor = (line: Line) =>
  !tracksExpiry(line)
    ? {}
    : adding(line)
      ? { expires_on: line.expiresOn, batch_no: line.batchNo.trim() || null }
      : line.batchId
        ? { batch_id: line.batchId }
        : {}
const batchOptions = (line: Line) => [
  { label: 'First to expire', value: null as unknown as string },
  ...line.batches.map((b) => ({
    label: `${b.expires_on}${b.batch_no ? ` · ${b.batch_no}` : ''} · ${Number(b.quantity)} left${b.expired ? ' · EXPIRED' : ''}`,
    value: b.id,
  })),
]

const ready = computed(
  () =>
    !!form.storeId &&
    form.lines.length > 0 &&
    form.lines.every(
      (l) => l.variantId && qty(l) > 0 && (!tracksExpiry(l) || !adding(l) || !!l.expiresOn),
    ),
)

async function submit(): Promise<void> {
  if (!form.storeId) return
  saving.value = true
  errors.clear()

  try {
    if (receiving.value) {
      await stockApi.receive({
        store_id: form.storeId,
        note: form.note.trim() || null,
        lines: form.lines.map((l) => ({
          variant_id: l.variantId!,
          quantity: baseQty(l),
          unit_cost_cents: baseCost(l),
          ...serialsFor(l),
          ...expiryFor(l),
          ...priceFor(l),
        })),
      })
    } else {
      await stockApi.adjust({
        store_id: form.storeId,
        reason: form.reason,
        note: form.note.trim() || null,
        lines: form.lines.map((l) => ({
          variant_id: l.variantId!,
          // Damage always removes stock.
          quantity_delta: form.reason === 'damage' || l.direction === 'remove' ? -qty(l) : qty(l),
          ...serialsFor(l),
          ...expiryFor(l),
        })),
      })
    }
    notifySuccess(receiving.value ? 'Stock received' : 'Stock adjusted')
    await router.push({ name: 'stock' })
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageHeader
    :title="receiving ? 'Receive stock' : 'Adjust stock'"
    :subtitle="
      receiving
        ? 'Record a delivery. A unit cost also becomes the item\'s current cost.'
        : 'Write off damaged stock or correct a count. Adjustments are recorded in the audit log.'
    "
  >
    <template #actions
      ><NButton @click="router.push({ name: 'stock' })">Back to stock</NButton></template
    >
  </PageHeader>

  <NCard>
    <FormErrors :messages="errors.unmatched(['store_id', ...serialFields])" />
    <NForm @submit.prevent="submit">
      <NSpace :size="16" style="margin-bottom: 8px" :wrap="true">
        <NFormItem
          label="Store"
          :feedback="errors.feedback('store_id')"
          :validation-status="errors.status('store_id')"
          style="min-width: 240px"
        >
          <StoreSelect v-model="form.storeId" />
        </NFormItem>
        <NFormItem v-if="!receiving" label="Reason">
          <NRadioGroup v-model:value="form.reason">
            <NRadioButton value="damage">Damage / loss</NRadioButton>
            <NRadioButton value="correction">Count correction</NRadioButton>
          </NRadioGroup>
        </NFormItem>
      </NSpace>

      <div v-for="(line, i) in form.lines" :key="line.key" class="line">
        <div class="line__item">
          <VariantPicker v-model="line.variantId" @pick="onPick(line, $event)" />
        </div>
        <NRadioGroup
          v-if="!receiving && form.reason === 'correction'"
          v-model:value="line.direction"
          size="small"
        >
          <NRadioButton value="add">Add</NRadioButton>
          <NRadioButton value="remove">Remove</NRadioButton>
        </NRadioGroup>
        <NInputNumber
          v-if="!tracksSerials(line)"
          v-model:value="line.quantity"
          :min="0"
          :placeholder="unitPlaceholder(line)"
          style="width: 130px"
        />
        <NCheckbox
          v-if="packable(line)"
          :checked="line.inPacks"
          @update:checked="togglePacks(line, $event)"
          >In packs ({{
            packLabel(line.variant?.packName, line.variant?.packSize, line.variant?.baseUnit)
          }})</NCheckbox
        >
        <span v-if="inPacks(line) && qty(line) > 0" class="muted line__count"
          >= {{ formatUnitQuantity(baseQty(line), line.variant?.baseUnit) }}</span
        >
        <span v-else class="line__count">{{ qty(line) }} unit(s)</span>
        <div v-if="receiving" style="width: 150px">
          <MoneyInput
            v-model="line.unitCostCents"
            :placeholder="
              inPacks(line)
                ? 'Cost per pack'
                : line.variant?.baseUnit
                  ? `Cost per ${unitLabel(line.variant.baseUnit)}`
                  : 'Unit cost'
            "
          />
        </div>
        <SellingPriceInput
          v-if="sellingPrice(line)"
          v-model="line.priceCents"
          v-model:old-stock="line.oldStock"
          :current-cents="line.variant?.priceCents"
          inline
        />
        <NButton quaternary :disabled="form.lines.length === 1" @click="form.lines.splice(i, 1)"
          >Remove</NButton
        >
        <template v-if="tracksExpiry(line)">
          <template v-if="adding(line)">
            <NFormItem
              label="Expires on"
              :feedback="errors.feedback(`lines.${i}.expires_on`)"
              :validation-status="errors.status(`lines.${i}.expires_on`)"
            >
              <NDatePicker
                v-model:formatted-value="line.expiresOn"
                value-format="yyyy-MM-dd"
                type="date"
                data-test="expires-on"
              />
            </NFormItem>
            <NFormItem label="Batch no. (optional)">
              <NInput v-model:value="line.batchNo" placeholder="e.g. L2412" style="width: 150px" />
            </NFormItem>
          </template>
          <NFormItem v-else label="From batch" style="min-width: 300px">
            <NSelect v-model:value="line.batchId" :options="batchOptions(line)" />
          </NFormItem>
        </template>
        <NFormItem
          v-if="tracksSerials(line)"
          class="line__serials"
          :label="
            receiving || line.direction === 'add'
              ? 'Serial / IMEI numbers (scan or type one per line)'
              : 'Serial / IMEI numbers of the units taken out'
          "
          :feedback="serialError(i)"
          :validation-status="serialError(i) ? 'error' : undefined"
        >
          <NInput
            v-model:value="line.serialsText"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 8 }"
            placeholder="e.g. 356938035643809"
          />
        </NFormItem>
      </div>
      <NButton dashed size="small" style="margin-bottom: 16px" @click="form.lines.push(newLine())"
        >+ Add another item</NButton
      >

      <NFormItem label="Note (optional)">
        <NInput
          v-model:value="form.note"
          :placeholder="
            receiving ? 'e.g. Delivery #4521 from supplier' : 'e.g. Dropped during unpacking'
          "
        />
      </NFormItem>
      <NSpace justify="end">
        <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!ready">{{
          receiving ? 'Receive stock' : 'Save adjustment'
        }}</NButton>
      </NSpace>
    </NForm>
  </NCard>
</template>

<style scoped>
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.line__count {
  width: 130px;
  color: #6b7280;
}
.line__serials {
  flex: 1 1 100%;
}
.line__item {
  flex: 1 1 320px;
  min-width: 240px;
}
</style>
