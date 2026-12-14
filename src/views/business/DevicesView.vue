<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NCheckbox,
  NDataTable,
  NModal,
  NSpace,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { devicesApi, tenantApi } from '@/api/endpoints'
import type { Device, PairingCode, Tenant } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { config } from '@/lib/config'
import { formatDateTime } from '@/lib/dates'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('devices.manage'))
const storeNames = computed(() => new Map(auth.stores.map((s) => [s.id, s.name])))

const includeRevoked = ref(false)
const list = useCursorList<Device>(devicesApi.list, () => ({
  include_revoked: includeRevoked.value || null,
}))
const tenant = ref<Tenant | null>(null)

async function refresh(): Promise<void> {
  await list.reload()
  tenant.value = await tenantApi.get().catch(() => tenant.value)
}
onMounted(async () => {
  await list.load()
  tenant.value = await tenantApi.get().catch(() => null)
})

const atLimit = computed(
  () => !!tenant.value?.usage && tenant.value.usage.devices >= tenant.value.max_devices,
)

// ---- Pairing ----
const showPair = ref(false)
const pairStore = ref<string | null>(auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : null)
const code = ref<PairingCode | null>(null)
const creating = ref(false)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined

const secondsLeft = computed(() =>
  code.value
    ? Math.max(0, Math.floor((new Date(code.value.expires_at).getTime() - now.value) / 1000))
    : 0,
)
const countdown = computed(
  () => `${Math.floor(secondsLeft.value / 60)}:${String(secondsLeft.value % 60).padStart(2, '0')}`,
)

function openPair(): void {
  code.value = null
  showPair.value = true
}

async function createCode(): Promise<void> {
  if (!pairStore.value) return
  creating.value = true
  try {
    code.value = await devicesApi.createPairingCode(pairStore.value)
    clearInterval(timer)
    timer = setInterval(() => (now.value = Date.now()), 1000)
  } catch (e) {
    notifyError(e)
  } finally {
    creating.value = false
  }
}

function closePair(): void {
  showPair.value = false
  clearInterval(timer)
  void refresh()
}

onBeforeUnmount(() => clearInterval(timer))

async function revoke(device: Device): Promise<void> {
  const ok = await confirmAction({
    title: `Revoke ${device.name}?`,
    content: 'The till is signed out immediately and must be paired again to sell.',
    positiveText: 'Revoke',
  })
  if (!ok) return
  try {
    await devicesApi.revoke(device.id)
    notifySuccess('Device revoked')
    await refresh()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Device>>(() => [
  {
    title: 'Device',
    key: 'name',
    render: (row) => h('span', { style: 'font-weight: 600' }, row.name),
  },
  { title: 'Store', key: 'store_id', render: (row) => storeNames.value.get(row.store_id) ?? '—' },
  { title: 'Last seen', key: 'last_seen_at', render: (row) => formatDateTime(row.last_seen_at) },
  {
    title: 'Status',
    key: 'is_revoked',
    render: (row) =>
      h(NTag, { size: 'small', bordered: false, type: row.is_revoked ? 'error' : 'success' }, () =>
        row.is_revoked ? `Revoked ${formatDateTime(row.revoked_at)}` : 'Active',
      ),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Device) =>
            row.is_revoked
              ? null
              : h(
                  NButton,
                  { size: 'small', type: 'error', ghost: true, onClick: () => revoke(row) },
                  () => 'Revoke',
                ),
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader
    title="Devices"
    :subtitle="
      tenant?.usage
        ? `${tenant.usage.devices} of ${tenant.max_devices} devices on your plan`
        : 'POS tills paired with your stores.'
    "
  >
    <template #actions>
      <NButton v-if="canManage" type="primary" :disabled="atLimit" @click="openPair"
        >Pair a device</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <NAlert v-if="atLimit && canManage" type="info" style="margin-bottom: 16px"
      >You've reached your plan's device limit. Revoke an old device or contact support for
      more.</NAlert
    >
    <div class="toolbar">
      <NCheckbox v-model:checked="includeRevoked">Show revoked devices</NCheckbox>
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="680"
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
    :show="showPair"
    preset="card"
    title="Pair a device"
    style="max-width: 460px"
    @update:show="(v: boolean) => !v && closePair()"
  >
    <template v-if="!code">
      <ol class="pair-steps">
        <li>
          <strong>Install the till app</strong> on the shop's Windows PC.
          <div style="margin: 8px 0 4px">
            <NButton tag="a" :href="config.tillDownloadUrl" download secondary data-test="till-download"
              >Download the till app</NButton
            >
          </div>
          <span class="muted pair-steps__note"
            >Open the downloaded file and it installs itself. If Windows says “Windows protected your
            PC”, choose <strong>More info → Run anyway</strong>. Already installed? Skip this.</span
          >
        </li>
        <li>
          <strong>Choose the store</strong> this till belongs to, then get a code to enter on the
          till.
        </li>
      </ol>
      <StoreSelect v-model="pairStore" />
      <NSpace justify="end" style="margin-top: 16px">
        <NButton @click="closePair">Cancel</NButton>
        <NButton type="primary" :loading="creating" :disabled="!pairStore" @click="createCode"
          >Get pairing code</NButton
        >
      </NSpace>
    </template>
    <template v-else>
      <p style="margin-top: 0">On the till, choose <strong>Pair this device</strong> and enter:</p>
      <div class="pairing-code" aria-live="polite">{{ code.code }}</div>
      <p v-if="secondsLeft > 0" class="muted" style="text-align: center">
        Valid for {{ countdown }} · works once
      </p>
      <NAlert v-else type="warning">This code has expired. Get a new one.</NAlert>
      <NSpace justify="end" style="margin-top: 16px">
        <NButton v-if="secondsLeft === 0" @click="createCode">Get a new code</NButton>
        <NButton type="primary" @click="closePair">Done</NButton>
      </NSpace>
    </template>
  </NModal>
</template>

<style scoped>
.pair-steps {
  margin: 0 0 16px;
  padding-left: 20px;
}
.pair-steps li + li {
  margin-top: 12px;
}
.pair-steps__note {
  display: block;
  font-size: 12px;
  line-height: 1.5;
}
.pairing-code {
  margin: 8px 0;
  padding: 16px;
  border-radius: 8px;
  background: var(--surface-muted);
  font-family: ui-monospace, 'SFMono-Regular', Menlo, monospace;
  font-size: 36px;
  font-weight: 700;
  letter-spacing: 0.25em;
  text-align: center;
}
</style>
