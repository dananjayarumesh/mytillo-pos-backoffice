<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NCard, NForm, NFormItem, NInput, NInputNumber, NSelect, NSpace } from 'naive-ui'
import { transfersApi } from '@/api/endpoints'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import type { BaseUnit } from '@/api/types'
import { roundQuantity } from '@/lib/money'
import { parseSerials } from '@/lib/transfers'
import { useAuthStore } from '@/stores/auth'
import { notifyError, notifySuccess } from '@/ui/feedback'

/** Send stock from one of your stores to another store. */
const auth = useAuthStore()
const router = useRouter()
const errors = useFormErrors()
const saving = ref(false)
const destinations = ref<{ id: string; name: string }[]>([])

interface Line {
  key: number
  variantId: string | null
  unitType: 'each' | 'weight'
  /** Ingredients: stock unit (decimal quantities). */
  baseUnit: BaseUnit | null
  tracksSerials: boolean
  quantity: number | null
  serials: string
}
let nextKey = 1
const newLine = (): Line => ({
  key: nextKey++,
  variantId: null,
  unitType: 'each',
  baseUnit: null,
  tracksSerials: false,
  quantity: null,
  serials: '',
})
const form = reactive({
  fromStoreId: auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : (null as string | null),
  toStoreId: null as string | null,
  note: '',
  lines: [newLine()] as Line[],
})
const toOptions = computed(() =>
  destinations.value
    .filter((s) => s.id !== form.fromStoreId)
    .map((s) => ({ label: s.name, value: s.id })),
)

onMounted(async () => {
  try {
    destinations.value = await transfersApi.destinations()
  } catch (e) {
    notifyError(e)
  }
})

function onPick(line: Line, v: PickedVariant | null): void {
  line.unitType = v?.unitType ?? 'each'
  line.baseUnit = v?.baseUnit ?? null
  line.tracksSerials = v?.tracksSerials ?? false
}
const qty = (l: Line) =>
  l.tracksSerials
    ? parseSerials(l.serials).length
    : roundQuantity(l.quantity ?? 0, l.unitType, l.baseUnit)
const ready = computed(
  () =>
    !!form.fromStoreId && !!form.toStoreId && form.lines.every((l) => l.variantId && qty(l) > 0),
)

async function send(): Promise<void> {
  if (!form.fromStoreId || !form.toStoreId) return
  saving.value = true
  errors.clear()
  try {
    const t = await transfersApi.send({
      from_store_id: form.fromStoreId,
      to_store_id: form.toStoreId,
      note: form.note.trim() || null,
      lines: form.lines.map((l) => ({
        variant_id: l.variantId!,
        quantity: qty(l),
        ...(l.tracksSerials ? { serials: parseSerials(l.serials) } : {}),
      })),
    })
    notifySuccess(`${t.number} sent`)
    await router.push({ name: 'transfer', params: { id: t.id } })
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageHeader
    title="New transfer"
    subtitle="The stock leaves the sending store now and arrives when the other store receives it."
  />
  <NCard>
    <FormErrors :messages="errors.unmatched(['from_store_id', 'to_store_id', 'note'])" />
    <NForm @submit.prevent="send">
      <NSpace :size="16">
        <NFormItem
          label="Send from"
          style="min-width: 220px"
          :feedback="errors.feedback('from_store_id')"
          :validation-status="errors.status('from_store_id')"
        >
          <StoreSelect v-model="form.fromStoreId" />
        </NFormItem>
        <NFormItem
          label="Send to"
          style="min-width: 220px"
          :feedback="errors.feedback('to_store_id')"
          :validation-status="errors.status('to_store_id')"
        >
          <NSelect
            v-model:value="form.toStoreId"
            :options="toOptions"
            placeholder="Choose a store"
            data-test="tr-to"
          />
        </NFormItem>
      </NSpace>
      <div v-for="(line, i) in form.lines" :key="line.key" class="line">
        <div class="row">
          <VariantPicker v-model="line.variantId" @pick="onPick(line, $event)" />
          <NInputNumber
            v-if="!line.tracksSerials"
            v-model:value="line.quantity"
            :min="0"
            :show-button="false"
            placeholder="Quantity"
            :data-test="`tr-qty-${i}`"
          />
          <span v-else class="muted">{{ qty(line) }} unit(s)</span>
          <NButton
            quaternary
            size="small"
            :disabled="form.lines.length === 1"
            @click="form.lines.splice(i, 1)"
            >Remove</NButton
          >
        </div>
        <NInput
          v-if="line.tracksSerials"
          v-model:value="line.serials"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 6 }"
          placeholder="Serial / IMEI numbers being sent, one per line"
        />
        <div
          v-if="errors.feedback(`lines.${i}.serials`) || errors.feedback(`lines.${i}.variant_id`)"
          class="err"
        >
          {{ errors.feedback(`lines.${i}.serials`) ?? errors.feedback(`lines.${i}.variant_id`) }}
        </div>
      </div>
      <NButton dashed size="small" style="margin: 4px 0 16px" @click="form.lines.push(newLine())"
        >+ Add item</NButton
      >
      <NFormItem label="Note">
        <NInput v-model:value="form.note" placeholder="e.g. Sent with the Tuesday van" />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="router.push({ name: 'transfers' })">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="saving"
          :disabled="!ready"
          data-test="tr-send"
          >Send</NButton
        >
      </NSpace>
    </NForm>
  </NCard>
</template>

<style scoped>
.line {
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.row {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) 140px 80px;
  gap: 10px;
  align-items: center;
}
.err {
  color: #d03050;
  font-size: 12px;
}
</style>
