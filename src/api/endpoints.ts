import { adminApi, api } from './index'
import type { Query } from './client'
import type {
  BaseUnit,
  ItemKind,
  OptionRecipe,
  RecipeLineInput,
  VariantRecipe,
  AccountEntry,
  OldStockChoice,
  StockPrice,
  SaleDetail,
  SaleSummary,
  AdminTenant,
  Barcode,
  BarcodeType,
  BusinessType,
  BusinessTypeCatalog,
  Category,
  Customer,
  CustomerAccount,
  Device,
  DiningTable,
  Discount,
  FeatureKey,
  ImportResult,
  Item,
  LabelTemplate,
  LoginResponse,
  LowStockRow,
  KitchenMode,
  KitchenTicket,
  ManualDiscount,
  ModifierGroup,
  Promotion,
  PurchaseOrder,
  PurchaseOrderStatus,
  Stocktake,
  StockTransfer,
  Supplier,
  Me,
  Paginated,
  PairingCode,
  Printer,
  Quotation,
  QuotationStatus,
  RepairJob,
  RepairStatus,
  Report,
  ReportName,
  Resource,
  Role,
  SalesSummaryRow,
  SerialNumber,
  StockLevel,
  StockMovement,
  StockBatch,
  Store,
  TaxRate,
  Tenant,
  TenantStatus,
  User,
  Variant,
  Voucher,
  VoucherState,
  WeightBarcodeLayout,
  QuoteRequest,
  QuoteRequestStatus,
} from './types'

const data = <T>(promise: Promise<Resource<T>>): Promise<T> => promise.then((r) => r.data)

// ---- Auth (public) ----
export const authApi = {
  signup: (body: {
    business_name: string
    owner_name: string
    email: string
    password: string
    business_type?: BusinessType
    turnstile_token?: string
  }) =>
    data(
      api.post<Resource<{ tenant_id: string; trial_ends_at: string; message: string }>>(
        '/signup',
        body,
      ),
    ),
  verifyEmail: (token: string) =>
    data(api.post<Resource<{ verified: boolean }>>('/verify-email', { token })),
  resendVerification: (email: string) => api.post('/verify-email/resend', { email }),
  login: (body: { email: string; password: string; tenant_id?: string }) =>
    data(api.post<Resource<LoginResponse>>('/login', body)),
  logout: () => api.post<void>('/logout'),
  forgotPassword: (email: string) => api.post('/password/forgot', { email }),
  resetPassword: (body: { email: string; token: string; password: string }) =>
    api.post('/password/reset', body),
  me: () => data(api.get<Resource<Me>>('/me')),
  businessTypes: () => data(api.get<Resource<BusinessTypeCatalog>>('/business-types')),
  tenant: () => data(api.get<Resource<Tenant>>('/tenant')),
}

// ---- Catalog ----
export type CategoryInput = {
  name: string
  color?: string | null
  parent_id?: string | null
  kitchen_station?: string | null
  send_to_kitchen?: boolean
}

export const categoriesApi = {
  list: (query: Query) => api.get<Paginated<Category>>('/categories', { query }),
  create: (body: CategoryInput) => data(api.post<Resource<Category>>('/categories', body)),
  update: (id: string, body: Partial<CategoryInput>) =>
    data(api.patch<Resource<Category>>(`/categories/${id}`, body)),
  remove: (id: string) => api.delete(`/categories/${id}`),
}

export interface VariantInput {
  name: string
  option_values?: Record<string, string> | null
  sku?: string | null
  price_cents: number
  cost_cents?: number | null
  is_active?: boolean
  barcodes?: string[]
}

export interface ItemOption {
  name: string
  values: string[]
}

export interface ItemInput {
  name: string
  /** Create only; never changes (ingredients feature). */
  kind?: ItemKind
  base_unit?: BaseUnit
  pack_name?: string | null
  pack_size?: string | null
  category_id?: string | null
  unit_type?: 'each' | 'weight'
  track_stock?: boolean
  tracks_serials?: boolean
  tracks_expiry?: boolean
  warranty_months?: number | null
  description?: string | null
  is_active?: boolean
  tax_rate_ids?: string[]
  modifier_group_ids?: string[]
  // Create only: explicit variants, generated options, or a single default variant.
  variants?: VariantInput[]
  options?: ItemOption[]
  price_cents?: number
  cost_cents?: number | null
  sku?: string | null
  barcodes?: string[]
}

export const itemsApi = {
  list: (query: Query) => api.get<Paginated<Item>>('/items', { query }),
  get: (id: string) => data(api.get<Resource<Item>>(`/items/${id}`)),
  create: (body: ItemInput) => data(api.post<Resource<Item>>('/items', body)),
  update: (id: string, body: Partial<ItemInput>) =>
    data(api.patch<Resource<Item>>(`/items/${id}`, body)),
  remove: (id: string) => api.delete(`/items/${id}`),
  uploadImage: (id: string, file: File) => {
    const form = new FormData()
    form.append('image', file)
    return data(api.post<Resource<Item>>(`/items/${id}/image`, form))
  },
  removeImage: (id: string) => data(api.delete<Resource<Item>>(`/items/${id}/image`)),
  addVariant: (itemId: string, body: VariantInput) =>
    data(api.post<Resource<Variant>>(`/items/${itemId}/variants`, body)),
  generateVariants: (
    itemId: string,
    body: { options: ItemOption[]; price_cents: number; cost_cents?: number | null },
  ) => data(api.post<Resource<Variant[]>>(`/items/${itemId}/variants`, body)),
  updateVariant: (
    itemId: string,
    variantId: string,
    body: Partial<VariantInput> & { old_stock?: OldStockChoice },
  ) => data(api.patch<Resource<Variant>>(`/items/${itemId}/variants/${variantId}`, body)),
  /** Stock per store and price (multi_price): the current price first, then old prices. */
  stockPrices: (itemId: string, storeId?: string | null) =>
    data(
      api.get<Resource<StockPrice[]>>(`/items/${itemId}/stock-prices`, {
        query: storeId ? { store_id: storeId } : {},
      }),
    ),
  /** Moves old stock at one price to another; to the current price merges it. */
  repriceStock: (
    itemId: string,
    body: {
      variant_id: string
      store_id?: string | null
      from_price_cents: number
      to_price_cents: number
    },
  ) =>
    data(api.post<Resource<{ quantity: string }>>(`/items/${itemId}/stock-prices/reprice`, body)),
  removeVariant: (itemId: string, variantId: string) =>
    api.delete(`/items/${itemId}/variants/${variantId}`),
  addBarcode: (variantId: string, body: { barcode?: string | null; type?: BarcodeType | null }) =>
    data(api.post<Resource<Barcode>>(`/variants/${variantId}/barcodes`, body)),
  removeBarcode: (variantId: string, barcodeId: string) =>
    api.delete(`/variants/${variantId}/barcodes/${barcodeId}`),
  importCsv: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return data(api.post<Resource<ImportResult>>('/items/import', form))
  },
  exportCsv: () => api.download('/items/export'),
  importTemplate: () => api.download('/items/import/template'),
}

// ---- Pricing and customers ----
export type TaxRateInput = {
  name: string
  rate_bps: number
  is_inclusive?: boolean
  is_default?: boolean
}
export type DiscountInput = Omit<Discount, 'id'>
export type CustomerInput = {
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
  tax_registration_no?: string | null
  notes?: string | null
}

export const taxRatesApi = {
  list: (query: Query = {}) => api.get<Paginated<TaxRate>>('/tax-rates', { query }),
  create: (body: TaxRateInput) => data(api.post<Resource<TaxRate>>('/tax-rates', body)),
  update: (id: string, body: Partial<TaxRateInput>) =>
    data(api.patch<Resource<TaxRate>>(`/tax-rates/${id}`, body)),
  remove: (id: string) => api.delete(`/tax-rates/${id}`),
}

export const discountsApi = {
  list: (query: Query = {}) => api.get<Paginated<Discount>>('/discounts', { query }),
  create: (body: DiscountInput) => data(api.post<Resource<Discount>>('/discounts', body)),
  update: (id: string, body: Partial<DiscountInput>) =>
    data(api.patch<Resource<Discount>>(`/discounts/${id}`, body)),
  remove: (id: string) => api.delete(`/discounts/${id}`),
}

export const customersApi = {
  list: (query: Query) => api.get<Paginated<Customer>>('/customers', { query }),
  create: (body: CustomerInput) => data(api.post<Resource<Customer>>('/customers', body)),
  update: (id: string, body: Partial<CustomerInput>) =>
    data(api.patch<Resource<Customer>>(`/customers/${id}`, body)),
  remove: (id: string) => api.delete(`/customers/${id}`),
  account: (id: string, cursor?: string | null) =>
    api.get<{
      data: CustomerAccount
      meta: { next_cursor: string | null; prev_cursor: string | null }
    }>(`/customers/${id}/account`, { query: { cursor, limit: 25 } }),
  recordPayment: (
    id: string,
    body: {
      amount_cents: number
      method: 'cash' | 'card' | 'other'
      reference?: string | null
      note?: string | null
    },
  ) => data(api.post<Resource<AccountEntry>>(`/customers/${id}/account-payments`, body)),
}

// ---- Quotations ----
export interface QuotationInput {
  customer_id?: string | null
  /** YYYY-MM-DD; defaults to today + the tenant's validity days. */
  valid_until?: string | null
  notes?: string | null
  manual_discount?: ManualDiscount | null
  lines: {
    variant_id: string
    quantity: number
    /** The quoted unit price; defaults to the catalog price. */
    unit_price_cents?: number | null
    manual_discount?: ManualDiscount | null
  }[]
}

export const quotationsApi = {
  list: (query: Query & { status?: QuotationStatus | null }) =>
    api.get<Paginated<Quotation>>('/quotations', { query }),
  get: (id: string) => data(api.get<Resource<Quotation>>(`/quotations/${id}`)),
  create: (body: QuotationInput & { store_id: string }) =>
    data(api.post<Resource<Quotation>>('/quotations', body)),
  update: (id: string, body: QuotationInput) =>
    data(api.patch<Resource<Quotation>>(`/quotations/${id}`, body)),
  cancel: (id: string) => data(api.post<Resource<Quotation>>(`/quotations/${id}/cancel`)),
}

// ---- Expiry batches ----
export const batchesApi = {
  list: (query: {
    store_id?: string | null
    variant_id?: string | null
    expiring_within?: number | null
  }) => data(api.get<Resource<StockBatch[]>>('/stock/batches', { query })),
}

// ---- Purchasing ----
export type SupplierInput = Omit<Supplier, 'id'>
export const suppliersApi = {
  list: (query: Query) => api.get<Paginated<Supplier>>('/suppliers', { query }),
  create: (body: SupplierInput) => data(api.post<Resource<Supplier>>('/suppliers', body)),
  update: (id: string, body: Partial<SupplierInput>) =>
    data(api.patch<Resource<Supplier>>(`/suppliers/${id}`, body)),
  remove: (id: string) => api.delete(`/suppliers/${id}`),
}

export interface PurchaseOrderInput {
  supplier_id: string
  store_id?: string
  expected_on?: string | null
  notes?: string | null
  lines: { variant_id: string; quantity: number; unit_cost_cents?: number | null }[]
}
export interface ReceiveLineInput {
  line_id: string
  quantity: number
  unit_cost_cents?: number | null
  serials?: string[]
  expires_on?: string | null
  batch_no?: string | null
  /** multi_price: this stock's selling price, and what happens to the stock already held. */
  price_cents?: number
  old_stock?: OldStockChoice
}
export const purchaseOrdersApi = {
  list: (query: Query & { status?: PurchaseOrderStatus | 'open' | null }) =>
    api.get<Paginated<PurchaseOrder>>('/purchase-orders', { query }),
  get: (id: string) => data(api.get<Resource<PurchaseOrder>>(`/purchase-orders/${id}`)),
  create: (body: PurchaseOrderInput) =>
    data(api.post<Resource<PurchaseOrder>>('/purchase-orders', body)),
  update: (id: string, body: PurchaseOrderInput) =>
    data(api.patch<Resource<PurchaseOrder>>(`/purchase-orders/${id}`, body)),
  act: (id: string, action: 'order' | 'close' | 'cancel') =>
    data(api.post<Resource<PurchaseOrder>>(`/purchase-orders/${id}/${action}`)),
  receive: (id: string, body: { note?: string | null; lines: ReceiveLineInput[] }) =>
    data(api.post<Resource<PurchaseOrder>>(`/purchase-orders/${id}/receive`, body)),
}

// ---- Transfers ----
export interface TransferInput {
  from_store_id: string
  to_store_id: string
  note?: string | null
  lines: { variant_id: string; quantity: number; serials?: string[] }[]
}
export const transfersApi = {
  list: (query: Query & { status?: StockTransfer['status'] | null; store_id?: string | null }) =>
    api.get<Paginated<StockTransfer>>('/transfers', { query }),
  get: (id: string) => data(api.get<Resource<StockTransfer>>(`/transfers/${id}`)),
  destinations: () =>
    data(api.get<Resource<{ id: string; name: string }[]>>('/transfers/destinations')),
  send: (body: TransferInput) => data(api.post<Resource<StockTransfer>>('/transfers', body)),
  receive: (id: string, lines?: { line_id: string; quantity?: number; serials?: string[] }[]) =>
    data(api.post<Resource<StockTransfer>>(`/transfers/${id}/receive`, lines ? { lines } : {})),
  cancel: (id: string) => data(api.post<Resource<StockTransfer>>(`/transfers/${id}/cancel`)),
}

// ---- Stocktakes ----
export const stocktakesApi = {
  list: (query: Query) => api.get<Paginated<Stocktake>>('/stocktakes', { query }),
  get: (id: string) => data(api.get<Resource<Stocktake>>(`/stocktakes/${id}`)),
  start: (body: { store_id: string; category_id?: string | null; note?: string | null }) =>
    data(api.post<Resource<Stocktake>>('/stocktakes', body)),
  count: (id: string, counts: { variant_id: string; quantity: number; add?: boolean }[]) =>
    data(api.post<Resource<Stocktake>>(`/stocktakes/${id}/counts`, { counts })),
  complete: (id: string, zeroUncounted: boolean) =>
    data(
      api.post<Resource<Stocktake>>(`/stocktakes/${id}/complete`, {
        zero_uncounted: zeroUncounted,
      }),
    ),
  cancel: (id: string) => data(api.post<Resource<Stocktake>>(`/stocktakes/${id}/cancel`)),
}

// ---- Vouchers ----
export const vouchersApi = {
  list: (query: Query & { state?: VoucherState | null }) =>
    api.get<Paginated<Voucher>>('/vouchers', { query }),
  get: (id: string) => data(api.get<Resource<Voucher>>(`/vouchers/${id}`)),
  void: (id: string, reason: string | null) =>
    data(api.post<Resource<Voucher>>(`/vouchers/${id}/void`, { reason })),
}

// ---- Promotions ----
export type PromotionInput = Omit<Promotion, 'id' | 'summary'>

export const promotionsApi = {
  list: () => data(api.get<Resource<Promotion[]>>('/promotions')),
  create: (body: PromotionInput) => data(api.post<Resource<Promotion>>('/promotions', body)),
  update: (id: string, body: PromotionInput) =>
    data(api.patch<Resource<Promotion>>(`/promotions/${id}`, body)),
  remove: (id: string) => api.delete(`/promotions/${id}`),
}

// ---- Restaurants ----
export interface ModifierGroupInput {
  name: string
  min_select: number
  max_select: number | null
  /** Options with an id are updated, new ones created, missing ones removed. */
  options: { id?: string; name: string; price_cents: number; is_active?: boolean }[]
}

/** Recipes for dishes and add-ons (ingredients feature). */
export const recipesApi = {
  forItem: (itemId: string) => data(api.get<Resource<VariantRecipe[]>>(`/items/${itemId}/recipes`)),
  saveVariant: (itemId: string, variantId: string, lines: RecipeLineInput[]) =>
    data(
      api.put<Resource<VariantRecipe>>(`/items/${itemId}/variants/${variantId}/recipe`, { lines }),
    ),
  forOption: (optionId: string) =>
    data(api.get<Resource<OptionRecipe>>(`/modifier-options/${optionId}/recipe`)),
  saveOption: (optionId: string, lines: RecipeLineInput[]) =>
    data(api.put<Resource<OptionRecipe>>(`/modifier-options/${optionId}/recipe`, { lines })),
}

export const modifierGroupsApi = {
  list: () => data(api.get<Resource<ModifierGroup[]>>('/modifier-groups')),
  create: (body: ModifierGroupInput) =>
    data(api.post<Resource<ModifierGroup>>('/modifier-groups', body)),
  update: (id: string, body: ModifierGroupInput) =>
    data(api.patch<Resource<ModifierGroup>>(`/modifier-groups/${id}`, body)),
  remove: (id: string) => api.delete(`/modifier-groups/${id}`),
}

export type DiningTableInput = Omit<DiningTable, 'id' | 'store_id'> & { store_id?: string }

export const tablesApi = {
  list: (storeId?: string | null) =>
    data(api.get<Resource<DiningTable[]>>('/tables', { query: { store_id: storeId } })),
  create: (body: DiningTableInput & { store_id: string }) =>
    data(api.post<Resource<DiningTable>>('/tables', body)),
  update: (id: string, body: Partial<DiningTableInput>) =>
    data(api.patch<Resource<DiningTable>>(`/tables/${id}`, body)),
  remove: (id: string) => api.delete(`/tables/${id}`),
}

export const kitchenApi = {
  tickets: (storeId: string, station: string | null) =>
    api.get<{ data: KitchenTicket[]; meta: { stations: string[]; server_time: string } }>(
      '/kitchen-tickets',
      { query: { store_id: storeId, station } },
    ),
  setStatus: (id: string, status: KitchenTicket['status']) =>
    data(api.patch<Resource<KitchenTicket>>(`/kitchen-tickets/${id}`, { status })),
}

// ---- Repairs ----
export interface RepairInput {
  customer_id?: string
  technician_id?: string | null
  device_type?: string
  brand?: string | null
  model?: string | null
  serial_number?: string | null
  fault?: string
  accessories?: string | null
  condition_notes?: string | null
  diagnosis?: string | null
  estimate_cents?: number | null
  promised_on?: string | null
  warranty_days?: number | null
  /** Parts and labour at the agreed price (replaces all lines). */
  lines?: { variant_id: string; quantity: number; unit_price_cents?: number | null }[]
}

export const repairsApi = {
  list: (query: Query & { status?: RepairStatus | 'open' | null }) =>
    api.get<Paginated<RepairJob>>('/repairs', { query }),
  get: (id: string) => data(api.get<Resource<RepairJob>>(`/repairs/${id}`)),
  create: (body: RepairInput & { store_id: string }) =>
    data(api.post<Resource<RepairJob>>('/repairs', body)),
  update: (id: string, body: RepairInput) =>
    data(api.patch<Resource<RepairJob>>(`/repairs/${id}`, body)),
  setStatus: (id: string, status: RepairStatus, note?: string | null) =>
    data(api.post<Resource<RepairJob>>(`/repairs/${id}/status`, { status, note })),
}

// ---- Reports ----
export const reportsApi = {
  salesSummary: (from: string, to: string) =>
    data(
      api.get<Resource<Report<SalesSummaryRow>>>('/reports/sales-summary', { query: { from, to } }),
    ),
  lowStock: () => data(api.get<Resource<Report<LowStockRow>>>('/reports/low-stock')),
}

// ---- Super admin ----
export interface AdminTenantUpdate {
  status?: TenantStatus
  paid_until?: string | null
  max_stores?: number
  max_devices?: number
  /** null = unlimited. */
  max_staff?: number | null
  business_type?: BusinessType
  /** null removes the override (back to the business type's default). */
  feature_overrides?: Partial<Record<FeatureKey, boolean | null>>
}

export const adminTenantsApi = {
  login: (body: { email: string; password: string }) =>
    data(
      adminApi.post<
        Resource<{ token: string; expires_at: string; admin: { id: string; email: string } }>
      >('/admin/login', body),
    ),
  logout: () => adminApi.post<void>('/admin/logout'),
  list: (query: Query) => adminApi.get<Paginated<AdminTenant>>('/admin/tenants', { query }),
  update: (id: string, body: AdminTenantUpdate) =>
    data(adminApi.patch<Resource<AdminTenant>>(`/admin/tenants/${id}`, body)),
  /** Permanently deletes the tenant, all its data and images. confirmName must equal its name. */
  destroy: (id: string, confirmName: string) =>
    adminApi.delete<void>(`/admin/tenants/${id}`, { body: { confirm_name: confirmName } }),
}

export const adminQuoteRequestsApi = {
  list: (query: Query) =>
    adminApi.get<Paginated<QuoteRequest>>('/admin/quote-requests', { query }),
  setStatus: (id: string, status: QuoteRequestStatus) =>
    data(adminApi.patch<Resource<QuoteRequest>>(`/admin/quote-requests/${id}`, { status })),
}

// ---- Account: tenant settings, staff, stores, devices ----
export interface TenantSettingsInput {
  name?: string
  settings?: Partial<{
    default_allow_negative_stock: boolean
    receipt_footer: string | null
    prices_include_tax: boolean
    weight_barcode: Partial<WeightBarcodeLayout>
    vat_registration_no: string | null
    quotation_validity_days: number
    quotation_terms: string | null
    repair_warranty_days: number
    repair_terms: string | null
    service_charge_bps: number
    service_charge_tax_rate_ids: string[]
    kitchen_mode: KitchenMode
    voucher_validity_months: number
  }>
}

export const tenantApi = {
  get: () => data(api.get<Resource<Tenant>>('/tenant')),
  update: (body: TenantSettingsInput) => data(api.patch<Resource<Tenant>>('/tenant', body)),
}

export interface UserInput {
  name: string
  email?: string | null
  password?: string | null
  pin?: string | null
  role: Role
  is_active?: boolean
  store_ids?: string[]
}

export const usersApi = {
  list: (query: Query) => api.get<Paginated<User>>('/users', { query }),
  create: (body: UserInput) => data(api.post<Resource<User>>('/users', body)),
  update: (id: string, body: Partial<UserInput>) =>
    data(api.patch<Resource<User>>(`/users/${id}`, body)),
  remove: (id: string) => api.delete(`/users/${id}`),
}

export type StoreInput = Omit<Store, 'id'>

export const storesApi = {
  list: (query: Query = {}) => api.get<Paginated<Store>>('/stores', { query }),
  create: (body: Partial<StoreInput> & { name: string }) =>
    data(api.post<Resource<Store>>('/stores', body)),
  update: (id: string, body: Partial<StoreInput>) =>
    data(api.patch<Resource<Store>>(`/stores/${id}`, body)),
  remove: (id: string) => api.delete(`/stores/${id}`),
}

export const devicesApi = {
  list: (query: Query) => api.get<Paginated<Device>>('/devices', { query }),
  createPairingCode: (storeId: string) =>
    data(api.post<Resource<PairingCode>>('/devices/pairing-codes', { store_id: storeId })),
  revoke: (id: string) => api.delete(`/devices/${id}`),
}

// ---- Stock ----
export interface StockLineInput {
  variant_id: string
  quantity?: string | number
  quantity_delta?: string | number
  unit_cost_cents?: number | null
  /** Serial-tracked items: one per unit. */
  serials?: string[]
  /** Expiry-tracked items: expiry and batch no. of stock coming in, or the batch taken out of. */
  expires_on?: string | null
  batch_no?: string | null
  batch_id?: string | null
  /** multi_price, receiving: this stock's selling price, and what happens to the stock already held. */
  price_cents?: number
  old_stock?: OldStockChoice
}

export const stockApi = {
  levels: (query: Query) => api.get<Paginated<StockLevel>>('/stock', { query }),
  movements: (query: Query) => api.get<Paginated<StockMovement>>('/stock/movements', { query }),
  receive: (body: { store_id: string; note?: string | null; lines: StockLineInput[] }) =>
    data(api.post<Resource<StockMovement[]>>('/stock/receive', body)),
  adjust: (body: {
    store_id: string
    reason: 'damage' | 'correction'
    note?: string | null
    lines: StockLineInput[]
  }) => data(api.post<Resource<StockMovement[]>>('/stock/adjustments', body)),
  setThreshold: (body: {
    store_id: string
    variant_id: string
    low_stock_threshold: string | number | null
  }) => data(api.patch<Resource<StockLevel>>('/stock/thresholds', body)),
}

export const serialsApi = {
  list: (query: Query) => api.get<Paginated<SerialNumber>>('/serials', { query }),
  get: (id: string) => data(api.get<Resource<SerialNumber>>(`/serials/${id}`)),
}

// ---- Printing and labels ----
export type PrinterInput = Omit<Printer, 'id'>
export type LabelTemplateInput = Omit<LabelTemplate, 'id'>

export const printersApi = {
  list: (query: Query = {}) => api.get<Paginated<Printer>>('/printers', { query }),
  create: (body: PrinterInput) => data(api.post<Resource<Printer>>('/printers', body)),
  update: (id: string, body: Partial<PrinterInput>) =>
    data(api.patch<Resource<Printer>>(`/printers/${id}`, body)),
  remove: (id: string) => api.delete(`/printers/${id}`),
}

export const labelTemplatesApi = {
  list: (query: Query = {}) => api.get<Paginated<LabelTemplate>>('/label-templates', { query }),
  create: (body: LabelTemplateInput) =>
    data(api.post<Resource<LabelTemplate>>('/label-templates', body)),
  update: (id: string, body: Partial<LabelTemplateInput>) =>
    data(api.patch<Resource<LabelTemplate>>(`/label-templates/${id}`, body)),
  remove: (id: string) => api.delete(`/label-templates/${id}`),
}

export const labelsApi = {
  /** Returns the label PDF. */
  render: (body: {
    template_id?: string | null
    store_id?: string | null
    items: { variant_id: string; copies: number }[]
  }) => api.postForBlob('/labels/render', body),
}

// ---- Reports (generic) ----
export interface ReportFilters {
  from?: string | null
  to?: string | null
  store_id?: string | null
  user_id?: string | null
}

export const anyReportApi = {
  run: (name: ReportName, filters: ReportFilters) =>
    data(
      api.get<Resource<Report<Record<string, unknown>>>>(`/reports/${name}`, {
        query: { ...filters },
      }),
    ),
  csv: (name: ReportName, filters: ReportFilters) =>
    api.download(`/reports/${name}`, { query: { ...filters, format: 'csv' } }),
}

// ---- Sales (owners and managers) ----
export interface SaleFilters {
  from?: string | null
  to?: string | null
  store_id?: string | null
  user_id?: string | null
  payment_method?: string | null
  order_type?: string | null
  /** 1 = with a return, 0 = without. */
  returned?: 0 | 1 | null
  /** Searches every date. */
  receipt_no?: number | null
}

export const salesApi = {
  list: (query: Query) => api.get<Paginated<SaleSummary>>('/sales', { query }),
  get: (id: string) => data(api.get<Resource<SaleDetail>>(`/sales/${id}`)),
  csv: (filters: SaleFilters) => api.download('/sales', { query: { ...filters, format: 'csv' } }),
}
