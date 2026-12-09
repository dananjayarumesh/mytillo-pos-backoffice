<script setup lang="ts">
import { computed } from 'vue'
import { NRadio, NRadioGroup } from 'naive-ui'
import type { OldStockChoice } from '@/api/types'
import MoneyInput from '@/components/MoneyInput.vue'
import { formatMoney } from '@/lib/money'

/**
 * A delivery's selling price (multi_price), pre-filled with the item's current price. When it
 * changes, asks what happens to the stock already held: keep it at the old price (the till then
 * offers both prices) or move it to the new one.
 */
const props = defineProps<{
  currentCents: number | null | undefined
  /** Inline: the input sits in a flex row and the choice wraps onto its own line at the end. */
  inline?: boolean
}>()
const price = defineModel<number | null>({ required: true })
const oldStock = defineModel<OldStockChoice>('oldStock', { required: true })

const changed = computed(
  () => price.value !== null && props.currentCents != null && price.value !== props.currentCents,
)
</script>

<template>
  <div class="selling" :class="{ 'selling--inline': inline }">
    <div class="selling__input" title="Selling price of this stock">
      <MoneyInput v-model="price" placeholder="Selling price" prefix="Sell Rs" />
    </div>
    <div v-if="changed" class="selling__choice" data-test="old-stock-choice">
      <div class="muted">New price. Stock already held at {{ formatMoney(currentCents) }}:</div>
      <NRadioGroup v-model:value="oldStock" size="small">
        <NRadio value="keep">Keep at {{ formatMoney(currentCents) }}</NRadio>
        <NRadio value="reprice">Change to {{ formatMoney(price) }}</NRadio>
      </NRadioGroup>
    </div>
  </div>
</template>

<style scoped>
.selling__input {
  width: 170px;
}
.selling__choice {
  margin-top: 6px;
  font-size: 12px;
}
/* In a wrapping flex row: the input stays in line, the choice takes a full line at the end. */
.selling--inline {
  display: contents;
}
.selling--inline .selling__choice {
  order: 1;
  flex: 1 1 100%;
  margin-top: -4px;
  padding-left: 2px;
}
</style>
