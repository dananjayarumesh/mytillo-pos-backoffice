<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  NAvatar,
  NButton,
  NDropdown,
  NIcon,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NLayoutSider,
  NMenu,
  NTag,
  type MenuOption,
} from 'naive-ui'
import { useMediaQuery } from '@vueuse/core'
import {
  BarChartOutline,
  BarcodeOutline,
  BuildOutline,
  CartOutline,
  ClipboardOutline,
  GitCompareOutline,
  BusinessOutline,
  CloudUploadOutline,
  CubeOutline,
  DesktopOutline,
  DocumentTextOutline,
  FolderOpenOutline,
  GiftOutline,
  GridOutline,
  HourglassOutline,
  LayersOutline,
  LogOutOutline,
  MenuOutline,
  OptionsOutline,
  PeopleOutline,
  PersonOutline,
  PricetagsOutline,
  PrintOutline,
  ReceiptOutline,
  RestaurantOutline,
  SettingsOutline,
  SpeedometerOutline,
  StorefrontOutline,
  SwapVerticalOutline,
  TicketOutline,
  NutritionOutline,
} from '@vicons/ionicons5'
import TenantStatusBanner from '@/components/TenantStatusBanner.vue'
import logoUrl from '@/assets/mytillo-white.svg'
import iconUrl from '@/assets/mytillo-icon-white.svg'
import { useAuthStore } from '@/stores/auth'
import type { FeatureKey } from '@/api/types'
import type { Capability } from '@/lib/permissions'
import { renderIcon } from '@/ui/icons'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const isMobile = useMediaQuery('(max-width: 768px)')
const collapsed = ref(isMobile.value)
watch(isMobile, (mobile) => (collapsed.value = mobile))

interface NavItem {
  /** A function when the label depends on the business. */
  label: string | (() => string)
  name: string
  icon: typeof CubeOutline
  capability?: Capability
  /** Given several, any one of them shows the entry. */
  feature?: FeatureKey | FeatureKey[]
}

interface NavGroup {
  label: string
  key: string
  icon: typeof CubeOutline
  children: NavItem[]
}

const nav: (NavItem | NavGroup)[] = [
  { label: 'Dashboard', name: 'dashboard', icon: SpeedometerOutline },
  {
    label: 'Catalog',
    key: 'catalog',
    icon: CubeOutline,
    children: [
      { label: 'Items', name: 'items', icon: CubeOutline, capability: 'catalog.view' },
      {
        label: 'Categories',
        name: 'categories',
        icon: FolderOpenOutline,
        capability: 'catalog.view',
      },
      {
        label: 'Ingredients',
        name: 'ingredients',
        icon: NutritionOutline,
        capability: 'catalog.view',
        feature: 'ingredients',
      },
      {
        label: 'Add-ons',
        name: 'modifier-groups',
        icon: OptionsOutline,
        capability: 'catalog.view',
        feature: 'modifiers',
      },
      {
        label: 'Import / export',
        name: 'items-import',
        icon: CloudUploadOutline,
        capability: 'catalog.view',
      },
      {
        label: 'Print labels',
        name: 'print-labels',
        icon: PrintOutline,
        capability: 'labels.manage',
      },
      {
        label: 'Label templates',
        name: 'label-templates',
        icon: TicketOutline,
        capability: 'catalog.view',
      },
    ],
  },
  {
    label: 'Pricing',
    key: 'pricing',
    icon: PricetagsOutline,
    children: [
      { label: 'Tax rates', name: 'tax-rates', icon: ReceiptOutline, capability: 'catalog.view' },
      { label: 'Discounts', name: 'discounts', icon: PricetagsOutline, capability: 'catalog.view' },
      {
        label: 'Promotions',
        name: 'promotions',
        icon: GiftOutline,
        capability: 'catalog.view',
        feature: 'promotions',
      },
    ],
  },
  {
    label: 'Purchasing',
    key: 'purchasing',
    icon: CartOutline,
    children: [
      {
        label: 'Purchase orders',
        name: 'purchase-orders',
        icon: DocumentTextOutline,
        capability: 'purchasing.view',
      },
      {
        label: 'Suppliers',
        name: 'suppliers',
        icon: BusinessOutline,
        capability: 'purchasing.view',
      },
    ],
  },
  {
    label: 'Stock',
    key: 'stock-group',
    icon: LayersOutline,
    children: [
      { label: 'Stock levels', name: 'stock', icon: LayersOutline, capability: 'stock.view' },
      {
        label: 'Movements',
        name: 'stock-movements',
        icon: SwapVerticalOutline,
        capability: 'stock.view',
      },
      {
        label: 'Transfers',
        name: 'transfers',
        icon: GitCompareOutline,
        capability: 'stock.view',
      },
      {
        label: 'Stocktakes',
        name: 'stocktakes',
        icon: ClipboardOutline,
        capability: 'stock.view',
      },
      {
        label: 'Expiring',
        name: 'expiring',
        icon: HourglassOutline,
        capability: 'stock.view',
        feature: 'batches',
      },
      {
        label: 'Serial numbers',
        name: 'serials',
        icon: BarcodeOutline,
        capability: 'stock.view',
        feature: 'serial_numbers',
      },
    ],
  },
  { label: 'Customers', name: 'customers', icon: PeopleOutline, capability: 'customers.view' },
  {
    // Businesses with exchanges but no gift vouchers only have store credit here.
    label: () => (auth.hasFeature('vouchers') ? 'Vouchers' : 'Store credit'),
    name: 'vouchers',
    icon: TicketOutline,
    capability: 'customers.view',
    feature: ['vouchers', 'exchanges'],
  },
  {
    label: 'Quotations',
    name: 'quotations',
    icon: DocumentTextOutline,
    capability: 'quotations.view',
    feature: 'quotations',
  },
  {
    label: 'Repairs',
    name: 'repairs',
    icon: BuildOutline,
    capability: 'repairs.view',
    feature: 'repairs',
  },
  { label: 'Sales', name: 'sales', icon: CartOutline, capability: 'reports.view' },
  { label: 'Reports', name: 'reports', icon: BarChartOutline, capability: 'reports.view' },
  {
    label: 'Business',
    key: 'business',
    icon: BusinessOutline,
    children: [
      { label: 'Branches', name: 'stores', icon: StorefrontOutline, capability: 'stores.view' },
      {
        label: 'Kitchen screen',
        name: 'kitchen',
        icon: RestaurantOutline,
        feature: 'dine_in',
      },
      {
        label: 'Tables',
        name: 'tables',
        icon: GridOutline,
        capability: 'stores.view',
        feature: 'dine_in',
      },
      { label: 'Staff', name: 'staff', icon: PersonOutline, capability: 'staff.view' },
      { label: 'Devices', name: 'devices', icon: DesktopOutline, capability: 'devices.view' },
      { label: 'Printers', name: 'printers', icon: PrintOutline, capability: 'printers.view' },
      { label: 'Settings', name: 'settings', icon: SettingsOutline, capability: 'settings.view' },
    ],
  },
]

function toOption(item: NavItem): MenuOption {
  return {
    key: item.name,
    icon: renderIcon(item.icon),
    label: () =>
      h(
        RouterLink,
        { to: { name: item.name } },
        { default: () => (typeof item.label === 'function' ? item.label() : item.label) },
      ),
  }
}

const menuOptions = computed<MenuOption[]>(() =>
  nav.flatMap((entry): MenuOption[] => {
    if ('children' in entry) {
      const children = entry.children.filter(
        (c) =>
          (!c.capability || auth.can(c.capability)) && (!c.feature || auth.hasFeature(c.feature)),
      )
      return children.length
        ? [
            {
              key: entry.key,
              label: entry.label,
              icon: renderIcon(entry.icon),
              children: children.map(toOption),
            },
          ]
        : []
    }
    return (!entry.capability || auth.can(entry.capability)) &&
      (!entry.feature || auth.hasFeature(entry.feature))
      ? [toOption(entry)]
      : []
  }),
)

/** Highlight the menu entry for the current section (e.g. item edit → Items). */
const activeKey = computed(() => (route.meta.menu as string | undefined) ?? (route.name as string))
const expandedKeys = ref(['catalog', 'pricing', 'purchasing', 'stock-group', 'business'])

const initials = computed(() =>
  (auth.user?.name ?? '?')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase(),
)

const userMenu = [{ label: 'Sign out', key: 'logout', icon: renderIcon(LogOutOutline) }]

async function onUserMenu(key: string): Promise<void> {
  if (key === 'logout') {
    await auth.logout()
    await router.push({ name: 'login' })
  }
}

watch(
  () => route.fullPath,
  () => {
    if (isMobile.value) {
      collapsed.value = true
    }
  },
)
</script>

<template>
  <NLayout has-sider style="height: 100vh">
    <NLayoutSider
      inverted
      bordered
      collapse-mode="width"
      :collapsed-width="isMobile ? 0 : 64"
      :width="232"
      :collapsed="collapsed"
      :native-scrollbar="false"
      @collapse="collapsed = true"
      @expand="collapsed = false"
    >
      <RouterLink :to="{ name: 'dashboard' }" class="brand" aria-label="mytillo home">
        <img v-if="collapsed" :src="iconUrl" alt="" class="brand__icon" />
        <img v-else :src="logoUrl" alt="mytillo" class="brand__logo" />
      </RouterLink>
      <NMenu
        inverted
        :value="activeKey"
        :options="menuOptions"
        :collapsed="collapsed"
        :collapsed-width="64"
        :collapsed-icon-size="22"
        v-model:expanded-keys="expandedKeys"
      />
    </NLayoutSider>

    <NLayout>
      <NLayoutHeader bordered class="topbar">
        <NButton quaternary circle aria-label="Toggle menu" @click="collapsed = !collapsed">
          <template #icon><NIcon :component="MenuOutline" /></template>
        </NButton>
        <div class="topbar__tenant">{{ auth.tenant?.name }}</div>
        <NDropdown :options="userMenu" trigger="click" @select="onUserMenu">
          <button class="topbar__user" type="button">
            <NAvatar round size="small" color="#2563eb">{{ initials }}</NAvatar>
            <span class="topbar__name">{{ auth.user?.name }}</span>
            <NTag size="small" round :bordered="false">{{ auth.user?.role }}</NTag>
          </button>
        </NDropdown>
      </NLayoutHeader>

      <NLayoutContent :native-scrollbar="false" content-style="padding: 24px; max-width: 1400px;">
        <TenantStatusBanner />
        <RouterView />
      </NLayoutContent>
    </NLayout>
  </NLayout>
</template>

<style scoped>
.brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 56px;
  color: #fff;
  text-decoration: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.brand__logo {
  height: 34px;
}
.brand__icon {
  height: 30px;
}
.topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 16px;
}
.topbar__tenant {
  flex: 1;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.topbar__user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  font: inherit;
}
.topbar__user:hover {
  background: rgba(0, 0, 0, 0.04);
}
@media (max-width: 600px) {
  .topbar__name {
    display: none;
  }
}
</style>
