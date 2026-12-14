import {
  createRouter,
  createWebHistory,
  type RouteRecordRaw,
  type Router,
  type RouterHistory,
} from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAdminStore } from '@/stores/admin'
import type { FeatureKey } from '@/api/types'
import type { Capability } from '@/lib/permissions'
import { pageLoading } from '@/ui/feedback'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** Back-office pages: needs a signed-in tenant user. */
    requiresAuth?: boolean
    /** Sign-in pages: redirect away when already signed in. */
    guestOnly?: boolean
    /** Super-admin pages. */
    admin?: boolean
    adminGuestOnly?: boolean
    capability?: Capability
    /** Optional feature (business type) the page needs; given several, any one of them. */
    feature?: FeatureKey | FeatureKey[]
    /** Menu entry to highlight (e.g. the item editor highlights "Items"). */
    menu?: string
  }
}

export const routes: RouteRecordRaw[] = [
  // The app layout comes first: its empty child (the dashboard) must win the match for "/".
  // The sign-in groups below also have path "/" and would otherwise match it on their own,
  // rendering just the layout (the logo).
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { title: 'Dashboard' },
      },
      {
        path: 'items',
        name: 'items',
        component: () => import('@/views/catalog/ItemsView.vue'),
        meta: { title: 'Items', capability: 'catalog.view' },
      },
      {
        path: 'items/new',
        name: 'item-create',
        component: () => import('@/views/catalog/ItemEditView.vue'),
        meta: { title: 'New item', capability: 'catalog.manage', menu: 'items' },
      },
      {
        path: 'items/import',
        name: 'items-import',
        component: () => import('@/views/catalog/ItemImportView.vue'),
        meta: { title: 'Import / export items', capability: 'catalog.view' },
      },
      {
        path: 'items/:id',
        name: 'item-edit',
        component: () => import('@/views/catalog/ItemEditView.vue'),
        props: true,
        meta: { title: 'Item', capability: 'catalog.view', menu: 'items' },
      },
      {
        path: 'categories',
        name: 'categories',
        component: () => import('@/views/catalog/CategoriesView.vue'),
        meta: { title: 'Categories', capability: 'catalog.view' },
      },
      {
        path: 'ingredients',
        name: 'ingredients',
        component: () => import('@/views/catalog/IngredientsView.vue'),
        meta: { title: 'Ingredients', capability: 'catalog.view', feature: 'ingredients' },
      },
      {
        path: 'modifier-groups',
        name: 'modifier-groups',
        component: () => import('@/views/catalog/ModifierGroupsView.vue'),
        meta: { title: 'Add-ons & options', capability: 'catalog.view', feature: 'modifiers' },
      },
      {
        path: 'tax-rates',
        name: 'tax-rates',
        component: () => import('@/views/pricing/TaxRatesView.vue'),
        meta: { title: 'Tax rates', capability: 'catalog.view' },
      },
      {
        path: 'discounts',
        name: 'discounts',
        component: () => import('@/views/pricing/DiscountsView.vue'),
        meta: { title: 'Discounts', capability: 'catalog.view' },
      },
      {
        path: 'promotions',
        name: 'promotions',
        component: () => import('@/views/pricing/PromotionsView.vue'),
        meta: { title: 'Promotions', capability: 'catalog.view', feature: 'promotions' },
      },
      {
        path: 'vouchers',
        name: 'vouchers',
        component: () => import('@/views/VouchersView.vue'),
        meta: {
          title: 'Vouchers',
          capability: 'customers.view',
          // Exchanges alone (electronics) still give store credit, shown on this screen.
          feature: ['vouchers', 'exchanges'],
        },
      },
      {
        path: 'customers',
        name: 'customers',
        component: () => import('@/views/CustomersView.vue'),
        meta: { title: 'Customers', capability: 'customers.view' },
      },
      {
        path: 'quotations',
        name: 'quotations',
        component: () => import('@/views/quotations/QuotationsView.vue'),
        meta: { title: 'Quotations', capability: 'quotations.view', feature: 'quotations' },
      },
      {
        path: 'quotations/new',
        name: 'quotation-create',
        component: () => import('@/views/quotations/QuotationEditView.vue'),
        meta: {
          title: 'New quotation',
          capability: 'quotations.manage',
          feature: 'quotations',
          menu: 'quotations',
        },
      },
      {
        path: 'quotations/:id',
        name: 'quotation-edit',
        component: () => import('@/views/quotations/QuotationEditView.vue'),
        props: true,
        meta: {
          title: 'Quotation',
          capability: 'quotations.view',
          feature: 'quotations',
          menu: 'quotations',
        },
      },
      {
        path: 'repairs',
        name: 'repairs',
        component: () => import('@/views/repairs/RepairsView.vue'),
        meta: { title: 'Repairs', capability: 'repairs.view', feature: 'repairs' },
      },
      {
        path: 'repairs/new',
        name: 'repair-create',
        component: () => import('@/views/repairs/RepairEditView.vue'),
        meta: {
          title: 'Book in a device',
          capability: 'repairs.manage',
          feature: 'repairs',
          menu: 'repairs',
        },
      },
      {
        path: 'repairs/:id',
        name: 'repair-edit',
        component: () => import('@/views/repairs/RepairEditView.vue'),
        props: true,
        meta: { title: 'Repair', capability: 'repairs.view', feature: 'repairs', menu: 'repairs' },
      },
      {
        path: 'stock',
        name: 'stock',
        component: () => import('@/views/stock/StockView.vue'),
        meta: { title: 'Stock', capability: 'stock.view' },
      },
      {
        path: 'stock/receive',
        name: 'stock-receive',
        component: () => import('@/views/stock/StockEntryView.vue'),
        props: { mode: 'receive' },
        meta: { title: 'Receive stock', capability: 'stock.manage', menu: 'stock' },
      },
      {
        path: 'stock/adjust',
        name: 'stock-adjust',
        component: () => import('@/views/stock/StockEntryView.vue'),
        props: { mode: 'adjust' },
        meta: { title: 'Adjust stock', capability: 'stock.manage', menu: 'stock' },
      },
      {
        path: 'transfers',
        name: 'transfers',
        component: () => import('@/views/stock/TransfersView.vue'),
        meta: { title: 'Transfers', capability: 'stock.view' },
      },
      {
        path: 'transfers/new',
        name: 'transfer-create',
        component: () => import('@/views/stock/TransferCreateView.vue'),
        meta: { title: 'New transfer', capability: 'stock.manage', menu: 'transfers' },
      },
      {
        path: 'transfers/:id',
        name: 'transfer',
        component: () => import('@/views/stock/TransferView.vue'),
        props: true,
        meta: { title: 'Transfer', capability: 'stock.view', menu: 'transfers' },
      },
      {
        path: 'stocktakes',
        name: 'stocktakes',
        component: () => import('@/views/stock/StocktakesView.vue'),
        meta: { title: 'Stocktakes', capability: 'stock.view' },
      },
      {
        path: 'stocktakes/:id',
        name: 'stocktake',
        component: () => import('@/views/stock/StocktakeView.vue'),
        props: true,
        meta: { title: 'Stocktake', capability: 'stock.view', menu: 'stocktakes' },
      },
      {
        path: 'stock/expiring',
        name: 'expiring',
        component: () => import('@/views/stock/ExpiringView.vue'),
        meta: { title: 'Expiring stock', capability: 'stock.view', feature: 'batches' },
      },
      {
        path: 'stock/serials',
        name: 'serials',
        component: () => import('@/views/stock/SerialsView.vue'),
        meta: { title: 'Serial numbers', capability: 'stock.view', feature: 'serial_numbers' },
      },
      {
        path: 'suppliers',
        name: 'suppliers',
        component: () => import('@/views/purchasing/SuppliersView.vue'),
        meta: { title: 'Suppliers', capability: 'purchasing.view' },
      },
      {
        path: 'purchase-orders',
        name: 'purchase-orders',
        component: () => import('@/views/purchasing/PurchaseOrdersView.vue'),
        meta: { title: 'Purchase orders', capability: 'purchasing.view' },
      },
      {
        path: 'purchase-orders/new',
        name: 'purchase-order-create',
        component: () => import('@/views/purchasing/PurchaseOrderEditView.vue'),
        meta: {
          title: 'New purchase order',
          capability: 'purchasing.manage',
          menu: 'purchase-orders',
        },
      },
      {
        path: 'purchase-orders/:id',
        name: 'purchase-order-edit',
        component: () => import('@/views/purchasing/PurchaseOrderEditView.vue'),
        props: true,
        meta: { title: 'Purchase order', capability: 'purchasing.view', menu: 'purchase-orders' },
      },
      {
        path: 'stock/movements',
        name: 'stock-movements',
        component: () => import('@/views/stock/StockMovementsView.vue'),
        meta: { title: 'Stock movements', capability: 'stock.view' },
      },
      {
        path: 'label-templates',
        name: 'label-templates',
        component: () => import('@/views/labels/LabelTemplatesView.vue'),
        meta: { title: 'Label templates', capability: 'catalog.view' },
      },
      {
        path: 'labels/print',
        name: 'print-labels',
        component: () => import('@/views/labels/PrintLabelsView.vue'),
        meta: { title: 'Print labels', capability: 'labels.manage' },
      },
      {
        path: 'sales',
        name: 'sales',
        component: () => import('@/views/sales/SalesView.vue'),
        meta: { title: 'Sales', capability: 'reports.view' },
      },
      {
        path: 'reports/:report?',
        name: 'reports',
        component: () => import('@/views/reports/ReportsView.vue'),
        meta: { title: 'Reports', capability: 'reports.view' },
      },
      {
        path: 'staff',
        name: 'staff',
        component: () => import('@/views/business/StaffView.vue'),
        meta: { title: 'Staff', capability: 'staff.view' },
      },
      {
        path: 'stores',
        name: 'stores',
        component: () => import('@/views/business/StoresView.vue'),
        meta: { title: 'Branches', capability: 'stores.view' },
      },
      {
        path: 'tables',
        name: 'tables',
        component: () => import('@/views/business/TablesView.vue'),
        meta: { title: 'Tables', capability: 'stores.view', feature: 'dine_in' },
      },
      {
        path: 'devices',
        name: 'devices',
        component: () => import('@/views/business/DevicesView.vue'),
        meta: { title: 'Devices', capability: 'devices.view' },
      },
      {
        path: 'printers',
        name: 'printers',
        component: () => import('@/views/business/PrintersView.vue'),
        meta: { title: 'Printers', capability: 'printers.view' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/views/business/SettingsView.vue'),
        meta: { title: 'Settings', capability: 'settings.view' },
      },
      {
        path: 'forbidden',
        name: 'forbidden',
        component: () => import('@/views/ForbiddenView.vue'),
        meta: { title: 'Not allowed' },
      },
    ],
  },
  {
    path: '/',
    component: () => import('@/layouts/AuthLayout.vue'),
    meta: { guestOnly: true },
    children: [
      {
        path: 'login',
        name: 'login',
        component: () => import('@/views/auth/LoginView.vue'),
        meta: { title: 'Sign in' },
      },
      {
        path: 'signup',
        name: 'signup',
        component: () => import('@/views/auth/SignupView.vue'),
        meta: { title: 'Create account' },
      },
      {
        path: 'forgot-password',
        name: 'forgot-password',
        component: () => import('@/views/auth/ForgotPasswordView.vue'),
        meta: { title: 'Forgot password' },
      },
    ],
  },
  {
    // Reached from email links, whether or not someone is signed in.
    path: '/',
    component: () => import('@/layouts/AuthLayout.vue'),
    children: [
      {
        path: 'verify-email',
        name: 'verify-email',
        component: () => import('@/views/auth/VerifyEmailView.vue'),
        meta: { title: 'Verify email' },
      },
      {
        path: 'reset-password',
        name: 'reset-password',
        component: () => import('@/views/auth/ResetPasswordView.vue'),
        meta: { title: 'Reset password' },
      },
    ],
  },
  {
    // A4 print page without the app layout (opens in its own tab).
    path: '/quotations/:id/print',
    name: 'quotation-print',
    component: () => import('@/views/quotations/QuotationPrintView.vue'),
    props: true,
    meta: {
      title: 'Quotation',
      requiresAuth: true,
      capability: 'quotations.view',
      feature: 'quotations',
    },
  },
  {
    // A copy of a sale's receipt, A4 or 80 mm (?size=receipt), outside the app layout.
    path: '/sales/:id/print',
    name: 'sale-print',
    component: () => import('@/views/sales/SalePrintView.vue'),
    props: true,
    meta: { title: 'Receipt', requiresAuth: true, capability: 'reports.view' },
  },
  {
    // Full screen for a kitchen tablet (outside the app layout).
    path: '/kitchen',
    name: 'kitchen',
    component: () => import('@/views/kitchen/KitchenView.vue'),
    meta: { title: 'Kitchen screen', requiresAuth: true, feature: 'dine_in' },
  },
  {
    path: '/purchase-orders/:id/print',
    name: 'purchase-order-print',
    component: () => import('@/views/purchasing/PurchaseOrderPrintView.vue'),
    props: true,
    meta: { title: 'Purchase order', requiresAuth: true, capability: 'purchasing.view' },
  },
  {
    path: '/repairs/:id/print',
    name: 'repair-print',
    component: () => import('@/views/repairs/RepairPrintView.vue'),
    props: true,
    meta: {
      title: 'Repair job',
      requiresAuth: true,
      capability: 'repairs.view',
      feature: 'repairs',
    },
  },
  {
    path: '/suspended',
    name: 'suspended',
    component: () => import('@/views/SuspendedView.vue'),
    meta: { title: 'Account suspended', requiresAuth: true },
  },
  {
    path: '/admin/login',
    component: () => import('@/layouts/AuthLayout.vue'),
    meta: { adminGuestOnly: true },
    children: [
      {
        path: '',
        name: 'admin-login',
        component: () => import('@/views/admin/AdminLoginView.vue'),
        meta: { title: 'Platform admin' },
      },
    ],
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { admin: true },
    children: [
      {
        path: '',
        name: 'admin-tenants',
        component: () => import('@/views/admin/AdminTenantsView.vue'),
        meta: { title: 'Tenants' },
      },
      {
        path: 'quote-requests',
        name: 'admin-quote-requests',
        component: () => import('@/views/admin/AdminQuoteRequestsView.vue'),
        meta: { title: 'Quote requests' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: 'Not found' },
  },
]

/** Builds the app router with its guards (tests pass a memory history). */
export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: () => ({ top: 0 }),
  })

  router.beforeEach(async (to) => {
    pageLoading.start()

    if (to.meta.admin || to.meta.adminGuestOnly) {
      const admin = useAdminStore()
      if (to.meta.admin && !admin.isAuthenticated) {
        return { name: 'admin-login' }
      }
      if (to.meta.adminGuestOnly && admin.isAuthenticated) {
        return { name: 'admin-tenants' }
      }
      return true
    }

    const auth = useAuthStore()

    if (to.meta.guestOnly && auth.isAuthenticated) {
      return { name: 'dashboard' }
    }

    if (!to.meta.requiresAuth) {
      return true
    }

    if (!auth.isAuthenticated) {
      auth.clear()
      return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
    }

    if (!auth.loaded) {
      try {
        await auth.fetchMe()
      } catch {
        auth.clear()
        return { name: 'login', query: { redirect: to.fullPath } }
      }
    }

    if (auth.status === 'suspended' && to.name !== 'suspended') {
      return { name: 'suspended' }
    }

    if (to.meta.capability && !auth.can(to.meta.capability)) {
      return { name: 'forbidden' }
    }

    if (to.meta.feature && !auth.hasFeature(to.meta.feature)) {
      return { name: 'forbidden' }
    }

    return true
  })

  router.afterEach((to, _from, failure) => {
    if (failure) {
      pageLoading.error()
    } else {
      pageLoading.finish()
    }
    document.title = to.meta.title ? `${to.meta.title} · mytillo` : 'mytillo'
  })

  router.onError(() => pageLoading.error())

  return router
}

const router = createAppRouter(createWebHistory(import.meta.env.BASE_URL))

export default router
