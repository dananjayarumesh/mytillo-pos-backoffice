<script setup lang="ts">
import { computed } from 'vue'
import { NInputNumber } from 'naive-ui'
import { centsToRupees, rupeesToCents } from '@/lib/money'

/** Edits an LKR amount shown in rupees; the model value is integer cents. */
const props = defineProps<{
  modelValue: number | null
  placeholder?: string
  disabled?: boolean
  /** Shown before the amount (default "Rs"). */
  prefix?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()

const rupees = computed({
  get: () => centsToRupees(props.modelValue),
  set: (value: number | null) => emit('update:modelValue', rupeesToCents(value)),
})
</script>

<template>
  <NInputNumber
    v-model:value="rupees"
    :min="0"
    :show-button="false"
    :placeholder="placeholder ?? '0.00'"
    :disabled="disabled"
    style="width: 100%"
  >
    <template #prefix>{{ prefix ?? 'Rs' }}</template>
  </NInputNumber>
</template>
