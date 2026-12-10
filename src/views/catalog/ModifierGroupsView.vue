<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  NButton,
  NCard,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSkeleton,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui'
import { modifierGroupsApi, recipesApi } from '@/api/endpoints'
import type { ModifierGroup, ModifierOption, OptionRecipe, RecipeLineInput } from '@/api/types'
import RecipeEditor from '@/components/RecipeEditor.vue'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatMoney } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/**
 * Add-ons and options for menu items (restaurants): e.g. Size (pick one: Regular, Large +Rs 300)
 * or Extras (any: Cheese +Rs 200). Attach groups to items in the item editor.
 */
const auth = useAuthStore()
const canEdit = computed(() => auth.can('catalog.manage'))

const groups = ref<ModifierGroup[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  try {
    groups.value = await modifierGroupsApi.list()
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

/** How the customer chooses: exactly one, optional one, or several (up to a limit). */
type Rule = 'one' | 'optional' | 'many'
const RULES: { value: Rule; label: string }[] = [
  { value: 'one', label: 'Must pick one' },
  { value: 'optional', label: 'Optional, one' },
  { value: 'many', label: 'Any number' },
]
function ruleOf(g: { min_select: number; max_select: number | null }): Rule {
  if (g.max_select === 1) return g.min_select >= 1 ? 'one' : 'optional'
  return 'many'
}
function describe(g: ModifierGroup): string {
  const r = ruleOf(g)
  if (r === 'one') return 'Must pick one'
  if (r === 'optional') return 'Optional, pick one'
  return g.max_select ? `Pick up to ${g.max_select}` : 'Pick any'
}

// ---- Editor ----
interface OptionRow {
  key: number
  id?: string
  name: string
  priceCents: number | null
  active: boolean
}
let nextKey = 1
const showForm = ref(false)
const editing = ref<ModifierGroup | null>(null)
const form = reactive({
  name: '',
  rule: 'one' as Rule,
  max: null as number | null,
  options: [] as OptionRow[],
})
const saving = ref(false)
const errors = useFormErrors()

function open(group: ModifierGroup | null): void {
  editing.value = group
  form.name = group?.name ?? ''
  form.rule = group ? ruleOf(group) : 'one'
  form.max = group?.max_select && group.max_select > 1 ? group.max_select : null
  form.options = group
    ? group.options.map((o) => ({
        key: nextKey++,
        id: o.id,
        name: o.name,
        priceCents: o.price_cents,
        active: o.is_active,
      }))
    : [
        { key: nextKey++, name: '', priceCents: 0, active: true },
        { key: nextKey++, name: '', priceCents: 0, active: true },
      ]
  errors.clear()
  showForm.value = true
}

const ready = computed(() => !!form.name.trim() && form.options.some((o) => o.name.trim()))

async function save(): Promise<void> {
  saving.value = true
  errors.clear()
  const body = {
    name: form.name.trim(),
    min_select: form.rule === 'one' ? 1 : 0,
    max_select: form.rule === 'many' ? (form.max ? Math.round(form.max) : null) : 1,
    options: form.options
      .filter((o) => o.name.trim())
      .map((o) => ({
        ...(o.id ? { id: o.id } : {}),
        name: o.name.trim(),
        price_cents: o.priceCents ?? 0,
        is_active: o.active,
      })),
  }
  try {
    if (editing.value) await modifierGroupsApi.update(editing.value.id, body)
    else await modifierGroupsApi.create(body)
    showForm.value = false
    notifySuccess('Saved')
    await load()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

// ---- Option recipes (ingredients feature): used once per pick, on top of the dish's ----
const ingredients = computed(() => auth.hasFeature('ingredients'))
const recipeOption = ref<ModifierOption | null>(null)
const recipe = ref<OptionRecipe | null>(null)
const showRecipe = ref(false)
const savingRecipe = ref(false)

async function openRecipe(option: ModifierOption): Promise<void> {
  recipeOption.value = option
  recipe.value = null
  showRecipe.value = true
  try {
    recipe.value = await recipesApi.forOption(option.id)
  } catch (e) {
    notifyError(e)
    showRecipe.value = false
  }
}

async function saveRecipe(lines: RecipeLineInput[]): Promise<void> {
  if (!recipeOption.value) return
  savingRecipe.value = true
  try {
    recipe.value = await recipesApi.saveOption(recipeOption.value.id, lines)
    notifySuccess('Recipe saved')
  } catch (e) {
    notifyError(e)
  } finally {
    savingRecipe.value = false
  }
}

async function remove(group: ModifierGroup): Promise<void> {
  const ok = await confirmAction({
    title: `Delete ${group.name}?`,
    content: group.items_count
      ? `It is removed from ${group.items_count} item(s). Past sales keep what was chosen.`
      : 'Past sales keep what was chosen.',
  })
  if (!ok) return
  try {
    await modifierGroupsApi.remove(group.id)
    notifySuccess('Deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}
</script>

<template>
  <PageHeader
    title="Add-ons & options"
    subtitle="Choices offered with menu items, such as size or extras. Attach them to items in the item editor."
  >
    <template #actions>
      <NButton v-if="canEdit" type="primary" data-test="new-group" @click="open(null)"
        >New group</NButton
      >
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="4" />
  <NCard v-else-if="!groups.length">
    <NEmpty
      description="No add-ons or options yet. Create a group such as “Size” or “Extras”."
      style="padding: 48px 0"
    />
  </NCard>
  <div v-else class="grid">
    <NCard v-for="g in groups" :key="g.id" :title="g.name" size="small" data-test="group-card">
      <template #header-extra>
        <NTag size="small" :bordered="false">{{ describe(g) }}</NTag>
      </template>
      <div v-for="o in g.options" :key="o.id" class="opt" :class="{ 'opt--off': !o.is_active }">
        <span>{{ o.name }}</span>
        <span>
          <NButton
            v-if="ingredients && o.id"
            text
            size="tiny"
            type="primary"
            style="margin-right: 8px"
            data-test="option-recipe"
            @click="openRecipe(o)"
            >Recipe</NButton
          >
          <span class="numeric">{{
            o.price_cents ? `+${formatMoney(o.price_cents)}` : 'Free'
          }}</span>
        </span>
      </div>
      <template #footer>
        <NSpace justify="space-between" align="center">
          <span class="muted">Used by {{ g.items_count ?? 0 }} item(s)</span>
          <NSpace v-if="canEdit">
            <NButton size="small" @click="open(g)">Edit</NButton>
            <NButton size="small" type="error" ghost @click="remove(g)">Delete</NButton>
          </NSpace>
        </NSpace>
      </template>
    </NCard>
  </div>

  <NModal
    v-model:show="showRecipe"
    preset="card"
    :title="`Recipe: ${recipeOption?.name ?? ''}`"
    style="max-width: 720px"
  >
    <p class="muted" style="margin-top: 0">
      Used up each time this is picked, on top of the dish's own recipe.
    </p>
    <NSkeleton v-if="!recipe" text :repeat="2" />
    <RecipeEditor
      v-else
      :recipe="recipe"
      :price-cents="recipeOption?.price_cents || null"
      :readonly="!canEdit"
      :saving="savingRecipe"
      @save="saveRecipe"
    />
  </NModal>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? `Edit ${editing.name}` : 'New group'"
    style="max-width: 560px"
  >
    <FormErrors :messages="errors.unmatched(['name', 'min_select', 'max_select'])" />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
        ><NInput v-model:value="form.name" placeholder="e.g. Size, Extras, Spice level"
      /></NFormItem>
      <NFormItem label="Customer chooses">
        <NRadioGroup v-model:value="form.rule">
          <NRadioButton v-for="r in RULES" :key="r.value" :value="r.value">{{
            r.label
          }}</NRadioButton>
        </NRadioGroup>
      </NFormItem>
      <NFormItem v-if="form.rule === 'many'" label="At most (optional)">
        <NInputNumber v-model:value="form.max" :min="2" :max="20" clearable placeholder="Any" />
      </NFormItem>

      <div class="opts-head"><span>Option</span><span>Extra price</span><span>On</span></div>
      <div v-for="(o, i) in form.options" :key="o.key" class="opt-row">
        <NInput v-model:value="o.name" :placeholder="i === 0 ? 'e.g. Regular' : 'e.g. Large'" />
        <MoneyInput v-model="o.priceCents" />
        <NSwitch v-model:value="o.active" />
        <NButton quaternary size="small" @click="form.options.splice(i, 1)">✕</NButton>
      </div>
      <NButton
        dashed
        size="small"
        data-test="add-option"
        @click="form.options.push({ key: nextKey++, name: '', priceCents: 0, active: true })"
        >+ Add option</NButton
      >
      <p class="muted" style="font-size: 12px">
        Switch an option off when it runs out; it stays on past receipts.
      </p>
      <NSpace justify="end" style="margin-top: 12px">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!ready"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}
.opt {
  display: flex;
  justify-content: space-between;
  padding: 3px 0;
}
.opt--off {
  color: #9ca3af;
  text-decoration: line-through;
}
.opts-head,
.opt-row {
  display: grid;
  grid-template-columns: 1fr 140px 44px 32px;
  gap: 8px;
  align-items: center;
}
.opts-head {
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 4px;
}
.opt-row {
  margin-bottom: 8px;
}
</style>
