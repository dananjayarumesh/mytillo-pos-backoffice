<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { tenantApi, usersApi } from '@/api/endpoints'
import type { Role, Tenant, User } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier' }
const ROLE_TYPE: Record<Role, 'success' | 'info' | 'default'> = {
  owner: 'success',
  manager: 'info',
  cashier: 'default',
}

const auth = useAuthStore()
const canManage = computed(() => auth.can('staff.manage'))
const storeNames = computed(() => new Map(auth.stores.map((s) => [s.id, s.name])))
const storeOptions = computed(() => auth.stores.map((s) => ({ label: s.name, value: s.id })))

const search = ref('')
const q = refDebounced(search, 300)
const role = ref<Role | null>(null)
const list = useCursorList<User>(usersApi.list, () => ({ q: q.value, role: role.value }))
// Plan limit on active managers and cashiers (owners don't count); null = unlimited.
const tenant = ref<Tenant | null>(null)
const staffLimit = computed(() =>
  tenant.value?.usage && tenant.value.max_staff !== null
    ? `${tenant.value.usage.staff} of ${tenant.value.max_staff} staff on your plan (owners not counted). `
    : '',
)
async function loadTenant(): Promise<void> {
  tenant.value = await tenantApi.get().catch(() => tenant.value)
}
onMounted(() => Promise.all([list.load(), loadTenant()]))

// ---- Form ----
const showForm = ref(false)
const editing = ref<User | null>(null)
const form = reactive({
  name: '',
  role: 'cashier' as Role,
  email: '',
  password: '',
  pin: '',
  is_active: true,
  store_ids: [] as string[],
})
const saving = ref(false)
const errors = useFormErrors()
const needsLogin = computed(() => form.role !== 'cashier')
const isSelf = computed(() => editing.value?.id === auth.user?.id)

function open(user: User | null): void {
  editing.value = user
  form.name = user?.name ?? ''
  form.role = user?.role ?? 'cashier'
  form.email = user?.email ?? ''
  form.password = ''
  form.pin = ''
  form.is_active = user?.is_active ?? true
  form.store_ids = [...(user?.store_ids ?? (auth.stores.length === 1 ? [auth.stores[0]!.id] : []))]
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  saving.value = true
  // Blank password/PIN on edit means "keep the current one".
  const body = {
    name: form.name.trim(),
    role: form.role,
    email: form.email.trim() || null,
    is_active: form.is_active,
    store_ids: form.store_ids,
    ...(form.password ? { password: form.password } : {}),
    ...(form.pin ? { pin: form.pin } : {}),
  }

  try {
    if (editing.value) {
      await usersApi.update(editing.value.id, body)
    } else {
      await usersApi.create(body)
    }
    showForm.value = false
    notifySuccess(editing.value ? 'Staff member updated' : 'Staff member added')
    await Promise.all([list.reload(), loadTenant()])
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(user: User): Promise<void> {
  const ok = await confirmAction({
    title: `Remove ${user.name}?`,
    content: 'They are signed out everywhere and can no longer sign in. Their sales history stays.',
  })
  if (!ok) return
  try {
    await usersApi.remove(user.id)
    notifySuccess('Staff member removed')
    await Promise.all([list.reload(), loadTenant()])
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<User>>(() => [
  {
    title: 'Name',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.email ?? 'No email (PIN only)'),
      ]),
  },
  {
    title: 'Role',
    key: 'role',
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: ROLE_TYPE[row.role] },
        () => ROLE_LABEL[row.role],
      ),
  },
  {
    title: 'Stores',
    key: 'store_ids',
    render: (row) =>
      row.role === 'owner'
        ? 'All stores'
        : (row.store_ids ?? []).map((id) => storeNames.value.get(id) ?? '?').join(', ') || '—',
  },
  { title: 'Till PIN', key: 'has_pin', render: (row) => (row.has_pin ? 'Set' : '—') },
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
          render: (row: User) =>
            h(NSpace, { justify: 'end' }, () => [
              h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit'),
              row.id !== auth.user?.id
                ? h(
                    NButton,
                    { size: 'small', type: 'error', ghost: true, onClick: () => remove(row) },
                    () => 'Remove',
                  )
                : null,
            ]),
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader
    title="Staff"
    :subtitle="`${staffLimit}Owners and managers sign in to the back office; everyone uses a PIN at the till.`"
  >
    <template #actions
      ><NButton v-if="canManage" type="primary" @click="open(null)"
        >Add staff member</NButton
      ></template
    >
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by name or email"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="role"
        clearable
        placeholder="Any role"
        style="width: 160px"
        :options="[
          { label: 'Owners', value: 'owner' },
          { label: 'Managers', value: 'manager' },
          { label: 'Cashiers', value: 'cashier' },
        ]"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="760"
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
    :title="editing ? `Edit ${editing.name}` : 'Add staff member'"
    style="max-width: 520px"
  >
    <FormErrors
      :messages="errors.unmatched(['name', 'role', 'email', 'password', 'pin', 'store_ids'])"
    />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
        ><NInput v-model:value="form.name"
      /></NFormItem>
      <NFormItem
        label="Role"
        :feedback="
          errors.feedback('role') ?? (isSelf ? 'You cannot change your own role.' : undefined)
        "
        :validation-status="errors.status('role')"
      >
        <NRadioGroup v-model:value="form.role" :disabled="isSelf">
          <NRadioButton value="cashier">Cashier</NRadioButton>
          <NRadioButton value="manager">Manager</NRadioButton>
          <NRadioButton value="owner">Owner</NRadioButton>
        </NRadioGroup>
      </NFormItem>
      <NFormItem
        :label="needsLogin ? 'Email' : 'Email (optional)'"
        :feedback="errors.feedback('email')"
        :validation-status="errors.status('email')"
      >
        <NInput v-model:value="form.email" :input-props="{ type: 'email', autocomplete: 'off' }" />
      </NFormItem>
      <NFormItem
        :label="needsLogin ? 'Back-office password' : 'Back-office password (optional)'"
        :feedback="
          errors.feedback('password') ??
          (editing ? 'Leave blank to keep the current password.' : 'At least 8 characters.')
        "
        :validation-status="errors.status('password')"
      >
        <NInput
          v-model:value="form.password"
          type="password"
          show-password-on="click"
          :input-props="{ autocomplete: 'new-password' }"
        />
      </NFormItem>
      <NFormItem
        label="Till PIN"
        :feedback="
          errors.feedback('pin') ??
          (editing?.has_pin
            ? 'Leave blank to keep the current PIN.'
            : '4 to 6 digits, unique in your business.')
        "
        :validation-status="errors.status('pin')"
      >
        <NInput
          v-model:value="form.pin"
          type="password"
          show-password-on="click"
          :maxlength="6"
          :allow-input="(v: string) => /^\d*$/.test(v)"
          :input-props="{ inputmode: 'numeric', autocomplete: 'off' }"
        />
      </NFormItem>
      <NFormItem
        v-if="form.role !== 'owner'"
        label="Stores"
        :feedback="errors.feedback('store_ids') ?? 'Where they can sell and what they can see.'"
        :validation-status="errors.status('store_ids')"
      >
        <NSelect v-model:value="form.store_ids" :options="storeOptions" multiple />
      </NFormItem>
      <NFormItem
        label="Active"
        :feedback="
          isSelf
            ? 'You cannot deactivate yourself.'
            : 'Inactive staff are signed out and cannot sign in.'
        "
      >
        <NSwitch v-model:value="form.is_active" :disabled="isSelf" />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="saving"
          :disabled="
            !form.name.trim() ||
            (needsLogin && !form.email.trim()) ||
            (needsLogin && !editing && form.password.length < 8) ||
            (!!form.pin && form.pin.length < 4)
          "
        >
          Save
        </NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>
