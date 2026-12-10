<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NAlert, NButton, NInputNumber, NSpace, NTag } from 'naive-ui'
import type { BaseUnit, Recipe, RecipeLineInput } from '@/api/types'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import {
  foodCostBps,
  foodCostLevel,
  formatFoodCost,
  quantityCost,
  unitLabel,
} from '@/lib/ingredients'
import { formatMoney } from '@/lib/money'

/**
 * Edits one recipe (a dish variant's or an add-on's): ingredients and quantities in each
 * ingredient's unit, with a live food cost at the ingredients' last cost.
 */
const props = defineProps<{
  recipe: Recipe | null
  /** The dish or add-on price, for the food cost %. */
  priceCents: number | null
  readonly?: boolean
  saving?: boolean
}>()
const emit = defineEmits<{ save: [lines: RecipeLineInput[]] }>()

interface Line {
  key: number
  ingredientId: string | null
  label: string | null
  baseUnit: BaseUnit | null
  unitCostCents: number | null
  quantity: number | null
  deleted: boolean
}

let nextKey = 1
const lines = ref<Line[]>([])

function reset(): void {
  lines.value = (props.recipe?.lines ?? []).map((l) => ({
    key: nextKey++,
    ingredientId: l.ingredient_variant_id,
    label: l.name,
    baseUnit: l.base_unit,
    unitCostCents: l.unit_cost_cents,
    quantity: Number(l.quantity),
    deleted: l.is_deleted,
  }))
}
watch(() => props.recipe, reset, { immediate: true })

function add(): void {
  lines.value.push({
    key: nextKey++,
    ingredientId: null,
    label: null,
    baseUnit: null,
    unitCostCents: null,
    quantity: null,
    deleted: false,
  })
}

function onPick(line: Line, v: PickedVariant | null): void {
  line.label = v?.label ?? null
  line.baseUnit = v?.baseUnit ?? null
  line.unitCostCents = v?.costCents ?? null
  line.deleted = false
}

/** Quantities go to the API with 3 decimals at most. */
const qty = (l: Line): string => (Math.round((l.quantity ?? 0) * 1000) / 1000).toFixed(3)
const lineCost = (l: Line): number | null =>
  l.unitCostCents === null || !l.quantity ? null : quantityCost(qty(l), l.unitCostCents)

const total = computed(() => lines.value.reduce((sum, l) => sum + (lineCost(l) ?? 0), 0))
const missingCost = computed(() =>
  lines.value.some((l) => l.ingredientId && l.unitCostCents === null),
)
const bps = computed(() => foodCostBps(total.value, props.priceCents))

const filled = computed(() => lines.value.filter((l) => l.ingredientId))
const duplicate = computed(() => {
  const ids = filled.value.map((l) => l.ingredientId)
  return ids.length !== new Set(ids).size
})
const valid = computed(() => !duplicate.value && filled.value.every((l) => (l.quantity ?? 0) > 0))
const dirty = computed(() => {
  const now = filled.value.map((l) => `${l.ingredientId}:${qty(l)}`).join('|')
  const was = (props.recipe?.lines ?? [])
    .map((l) => `${l.ingredient_variant_id}:${Number(l.quantity).toFixed(3)}`)
    .join('|')
  return now !== was
})

const inputs = computed<RecipeLineInput[]>(() =>
  filled.value.map((l) => ({ ingredient_variant_id: l.ingredientId!, quantity: qty(l) })),
)

function save(): void {
  emit('save', inputs.value)
}
</script>

<template>
  <div class="recipe">
    <div v-if="!lines.length" class="muted recipe__empty">
      No recipe: selling it uses no ingredients.
    </div>
    <div v-for="(line, i) in lines" :key="line.key" class="recipe__line">
      <div class="recipe__item">
        <VariantPicker
          v-model="line.ingredientId"
          kind="ingredient"
          :initial-label="line.label"
          :disabled="readonly"
          placeholder="Search ingredients"
          @pick="onPick(line, $event)"
        />
      </div>
      <NInputNumber
        v-model:value="line.quantity"
        :min="0"
        :show-button="false"
        :disabled="readonly"
        placeholder="Qty"
        style="width: 140px"
      >
        <template #suffix>{{ unitLabel(line.baseUnit) }}</template>
      </NInputNumber>
      <span class="recipe__cost">{{
        lineCost(line) === null ? '—' : formatMoney(lineCost(line))
      }}</span>
      <NTag v-if="line.deleted" size="small" type="warning" :bordered="false">Deleted</NTag>
      <NButton v-if="!readonly" quaternary size="small" @click="lines.splice(i, 1)">Remove</NButton>
    </div>
    <NButton v-if="!readonly" dashed size="small" @click="add">+ Add ingredient</NButton>

    <NAlert v-if="duplicate" type="error" :show-icon="false" class="recipe__alert">
      Each ingredient can appear once.
    </NAlert>
    <NAlert v-else-if="missingCost" type="warning" :show-icon="false" class="recipe__alert">
      Some ingredients have no cost yet, so the food cost is too low.
    </NAlert>

    <NSpace justify="space-between" align="center" class="recipe__footer">
      <span>
        Food cost <strong>{{ formatMoney(total) }}</strong>
        <template v-if="bps !== null">
          ·
          <span :class="{ recipe__high: foodCostLevel(bps) === 'high' }"
            >{{ formatFoodCost(bps) }} of {{ formatMoney(priceCents) }}</span
          >
        </template>
      </span>
      <NSpace v-if="!readonly">
        <slot name="actions" :lines="inputs" :valid="valid" />
        <NButton size="small" :disabled="!dirty" @click="reset">Undo</NButton>
        <NButton
          type="primary"
          size="small"
          :disabled="!dirty || !valid"
          :loading="saving"
          @click="save"
          >Save recipe</NButton
        >
      </NSpace>
    </NSpace>
  </div>
</template>

<style scoped>
.recipe__line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.recipe__item {
  flex: 1;
  min-width: 220px;
}
.recipe__cost {
  width: 100px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.recipe__empty {
  margin-bottom: 8px;
}
.recipe__alert {
  margin-top: 8px;
}
.recipe__footer {
  margin-top: 12px;
}
.recipe__high {
  color: var(--error-color, #dc2626);
  font-weight: 600;
}
</style>
