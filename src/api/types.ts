/** Shapes returned by the mytillo API (v1). Money is integer cents; quantities are 3-decimal strings. */

export type Role = 'owner' | 'manager' | 'cashier'
export type TenantStatus = 'trial' | 'active' | 'expired' | 'suspended'

export interface Paginated<T> {
  data: T[]
  meta: { per_page: number; next_cursor: string | null; prev_cursor: string | null }
}

export interface Resource<T> {
  data: T
}

export interface User {
  id: string
  name: string
  email: string | null
  role: Role
  is_active: boolean
  has_pin: boolean
  store_ids?: string[]
  created_at: string
  updated_at: string
}

export interface WeightBarcodeLayout {
  enabled: boolean
  prefix: string
  item_code_digits: number
  weight_digits: number
  divisor: number
}

/** Keys of the API's config/features.php (only features that exist are listed). */
export type FeatureKey =
  | 'weighed_goods'
  | 'serial_numbers'
  | 'customer_accounts'
  | 'quotations'
  | 'repairs'
  | 'modifiers'
  | 'dine_in'
  | 'promotions'
  | 'batches'
  | 'exchanges'
  | 'vouchers'
  | 'size_grid'
  | 'multi_price'
  | 'ingredients'

export type BusinessType = 'supermarket' | 'clothing' | 'electronics' | 'general' | 'restaurant'

export interface BusinessTypeCatalog {
  /** `signup: false` (restaurants) means the type is not offered at signup here. */
  business_types: { key: BusinessType; label: string; signup?: boolean }[]
  features: { key: FeatureKey; label: string; business_types: BusinessType[] }[]
}

export interface Tenant {
  id: string
  name: string
  business_type: BusinessType
  /** Enabled optional features (business type defaults plus super-admin overrides). */
  features: FeatureKey[]
  owner_email: string
  status: TenantStatus
  effective_status: TenantStatus
  trial_ends_at: string | null
  paid_until: string | null
  email_verified_at: string | null
  max_stores: number
  max_devices: number
  /** Active managers and cashiers allowed (owners don't count); null = unlimited. */
  max_staff: number | null
  settings: {
    default_allow_negative_stock: boolean
    receipt_footer: string | null
    prices_include_tax: boolean
    weight_barcode: WeightBarcodeLayout
    /** When set, receipts print as tax invoices. */
    vat_registration_no: string | null
    /** Quotations: default days a quote is valid, and the terms printed on it. */
    quotation_validity_days: number
    quotation_terms: string | null
    /** Repairs: default warranty on a repair (days) and the terms printed on job tickets. */
    repair_warranty_days: number
    repair_terms: string | null
    /** Dine-in service charge (bps, 1000 = 10%) and the taxes charged on it. */
    service_charge_bps: number
    service_charge_tax_rate_ids: string[]
    /** Where kitchen tickets go. */
    kitchen_mode: KitchenMode
    /** Months gift vouchers and store credit stay valid (0 = no expiry). */
    voucher_validity_months: number
  }
  usage?: { stores: number; devices: number; staff: number }
}

export interface Store {
  id: string
  name: string
  address: string | null
  phone: string | null
  receipt_header: string | null
  receipt_footer: string | null
  day_cutoff_hour: number
  allow_negative_stock: boolean
}

export interface LoginSuccess {
  token: string
  token_type: 'Bearer'
  expires_at: string
  user: User
  tenant: Tenant
}

export interface TenantChoice {
  id: string
  name: string
}

export type LoginResponse =
  LoginSuccess | { tenant_selection_required: true; tenants: TenantChoice[] }

export interface Me {
  user: User
  tenant: Tenant
  stores: Store[]
}

export interface Category {
  id: string
  name: string
  color: string | null
  parent_id: string | null
  /** Restaurants: the kitchen station for its items (null = Kitchen); off = never sent. */
  kitchen_station?: string | null
  send_to_kitchen?: boolean
  created_at: string
  updated_at: string
}

export type BarcodeType = 'ean13' | 'upca' | 'code128' | 'custom'

export interface Barcode {
  id: string
  variant_id: string
  barcode: string
  type: BarcodeType
}

export interface Variant {
  id: string
  item_id: string
  name: string
  option_values: Record<string, string> | null
  sku: string
  price_cents: number
  cost_cents: number | null
  is_active: boolean
  barcodes?: Barcode[]
}

export type UnitType = 'each' | 'weight'

/** `ingredient`: bought and used up by recipes, never sold (ingredients feature). */
export type ItemKind = 'product' | 'ingredient'

/** Unit an ingredient's stock and recipes are counted in. */
export type BaseUnit = 'kg' | 'g' | 'l' | 'ml' | 'pcs'

export interface Item {
  id: string
  name: string
  kind: ItemKind
  /** Ingredients: the unit stock and recipes use. */
  base_unit: BaseUnit | null
  /** Ingredients: optional purchase pack, e.g. "Bag" of `pack_size` base units. */
  pack_name: string | null
  pack_size: string | null
  category_id: string | null
  category?: Category | null
  unit_type: UnitType
  track_stock: boolean
  /** Each unit has a serial/IMEI recorded when received and sold. */
  /** Stock received in batches with expiry dates (batches feature). */
  tracks_expiry?: boolean
  tracks_serials: boolean
  warranty_months: number | null
  image_path: string | null
  image_url: string | null
  description: string | null
  is_active: boolean
  tax_rate_ids?: string[]
  /** Add-on and option groups, in the order the till asks them (modifiers feature). */
  modifier_group_ids?: string[]
  variants?: Variant[]
  created_at: string
  updated_at: string
}

export interface TaxRate {
  id: string
  name: string
  rate_bps: number
  is_inclusive: boolean
  is_default: boolean
}

export type DiscountType = 'percent' | 'fixed'

export interface Discount {
  id: string
  name: string
  type: DiscountType
  /** Basis points for percent (1000 = 10%), cents for fixed. */
  value: number
  requires_manager: boolean
  is_active: boolean
}

export interface Customer {
  id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  /** VAT/TIN number, printed on tax invoices. */
  tax_registration_no: string | null
  notes: string | null
  /** What the customer owes on account (credit sales). */
  account_balance_cents: number
  created_at: string
}

export interface ImportResult {
  items_created: number
  variants_created: number
  categories_created: number
}

export interface Report<Row> {
  report: string
  filters: {
    from: string | null
    to: string | null
    store_id: string | null
    user_id: string | null
  }
  columns: string[]
  rows: Row[]
  totals: Record<string, number>
}

export interface SalesSummaryRow {
  date: string
  sales_count: number
  subtotal_cents: number
  discount_cents: number
  tax_cents: number
  rounding_cents: number
  total_cents: number
  refunds_cents: number
  net_cents: number
}

export interface LowStockRow {
  store: string
  item: string
  variant: string
  sku: string
  quantity: string
  threshold: string
}

export interface AdminTenant {
  id: string
  name: string
  business_type: BusinessType
  feature_overrides: Partial<Record<FeatureKey, boolean>>
  features: FeatureKey[]
  owner_email: string
  status: TenantStatus
  effective_status: TenantStatus
  trial_ends_at: string | null
  paid_until: string | null
  email_verified_at: string | null
  max_stores: number
  max_devices: number
  max_staff: number | null
  usage: { stores: number; devices: number; staff: number; last_sale_at: string | null }
  created_at: string
}

export interface Device {
  id: string
  store_id: string
  name: string
  is_revoked: boolean
  last_seen_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface PairingCode {
  code: string
  store_id: string
  expires_at: string
}

export interface VariantSummary {
  id: string
  name: string
  sku: string
  item_id: string
  item_name: string | null
  unit_type: UnitType | null
  /** Ingredients count stock in a base unit. */
  kind?: ItemKind | null
  base_unit?: BaseUnit | null
}

export interface StockLevel {
  id: string
  store_id: string
  variant_id: string
  quantity: string
  low_stock_threshold: string | null
  is_low: boolean
  variant?: VariantSummary
  updated_at: string
}

export type StockReason =
  | 'initial'
  | 'receive'
  | 'adjustment'
  | 'sale'
  | 'return'
  | 'damage'
  | 'correction'
  | 'stocktake'
  | 'transfer_out'
  | 'transfer_in'
  | 'recipe'
  | 'recipe_return'

export interface StockMovement {
  id: string
  store_id: string
  variant_id: string
  quantity_delta: string
  quantity_after: string
  reason: StockReason
  ref_type: string | null
  ref_id: string | null
  note: string | null
  user_id: string | null
  unit_cost_cents: number | null
  variant?: VariantSummary
  created_at: string
}

/** kitchen: prints kitchen tickets for its station (restaurants). */
export type PrinterRole = 'receipt' | 'label' | 'kitchen'

export interface Printer {
  id: string
  store_id: string
  device_id: string | null
  name: string
  role: PrinterRole
  /** Kitchen printers: the station they print (null = Kitchen). */
  station?: string | null
  /** system: an ordinary (inkjet/laser) printer; the till prints A5 pages through Windows. */
  connection: 'usb' | 'network' | 'system'
  language: 'escpos' | 'tspl' | 'zpl'
  address: string | null
  paper_width_mm: number | null
  /** Print head resolution (label printers place text and barcodes in dots). */
  dpi: number
  opens_drawer: boolean
}

export type LabelElementType =
  'text' | 'item_name' | 'variant_name' | 'sku' | 'price' | 'barcode' | 'store_name'

export interface LabelElement {
  type: LabelElementType
  x_mm: number
  y_mm: number
  width_mm?: number | null
  height_mm?: number | null
  font_size?: number | null
  bold?: boolean
  align?: 'L' | 'C' | 'R'
  text?: string | null
  show_text?: boolean
}

export interface LabelTemplate {
  id: string
  name: string
  /** Decimal strings from the API, e.g. "50.00". */
  width_mm: string | number
  height_mm: string | number
  elements: LabelElement[]
  is_default: boolean
}

export type ReportName =
  | 'sales-summary'
  | 'sales-by-item'
  | 'sales-by-category'
  | 'sales-by-user'
  | 'sales-by-order-type'
  | 'promotions'
  | 'expiring'
  | 'payments'
  | 'taxes'
  | 'returns'
  | 'shifts'
  | 'stock-valuation'
  | 'low-stock'
  | 'ingredient-usage'
  | 'food-cost'
export type SerialStatus = 'in_stock' | 'sold' | 'removed' | 'in_transit'

export interface SerialNumber {
  id: string
  serial: string
  status: SerialStatus
  variant_id: string
  item_id: string | null
  name: string | null
  sku: string | null
  store?: { id: string; name: string }
  customer?: { id: string; name: string; phone: string | null } | null
  sale?: { id: string; receipt_no: number; store_id: string } | null
  sold_at: string | null
  warranty_ends_at: string | null
  under_warranty: boolean
  events?: {
    event: 'received' | 'sold' | 'returned' | 'removed' | 'transfer_out' | 'transfer_in'
    store: string | null
    user: string | null
    ref_type: string | null
    ref_id: string | null
    note: string | null
    at: string
  }[]
  created_at: string
}

export interface AccountEntry {
  id: string
  customer_id: string
  type: 'sale' | 'payment' | 'refund'
  /** + increases what the customer owes, − reduces it. */
  amount_cents: number
  balance_after_cents: number
  sale_id: string | null
  receipt_no?: number | null
  return_id: string | null
  method: 'cash' | 'card' | 'other' | null
  tendered_cents: number | null
  change_cents: number | null
  reference: string | null
  note: string | null
  store?: string | null
  user?: string | null
  created_at: string
}

export interface CustomerAccount {
  customer: Customer
  balance_cents: number
  entries: AccountEntry[]
}

// ---- Quotations ----
export type QuotationStatus = 'open' | 'expired' | 'converted' | 'cancelled'

/** percent: basis points (1000 = 10%); fixed: cents. */
export interface ManualDiscount {
  type: 'percent' | 'fixed'
  value: number
}

export interface QuotationLine {
  id: string
  variant_id: string
  name: string
  sku: string
  quantity: string
  unit_price_cents: number
  manual_discount: ManualDiscount | null
  discount_cents: number
  tax_cents: number
  line_total_cents: number
  warranty_months: number | null
  unit_type?: 'each' | 'weight'
  /** Tax rates as quoted (applied in this order). */
  taxes?: { tax_rate_id: string; rate_bps: number; is_inclusive: boolean }[]
}

/** What a printed quotation shows (A4 in the back office, receipt printer at the till). */
export interface QuotationDocument {
  title: string
  business_name: string
  vat_registration_no: string | null
  store: { name: string; address: string | null; phone: string | null }
  number: string
  date: string
  valid_until: string
  prepared_by: string | null
  customer: {
    name: string
    phone: string | null
    email: string | null
    address: string | null
    tax_registration_no: string | null
  } | null
  lines: {
    name: string
    sku: string
    quantity: string
    unit_price_cents: number
    discount_cents: number
    line_total_cents: number
    warranty_months: number | null
  }[]
  subtotal_cents: number
  discount_cents: number
  tax_cents: number
  total_cents: number
  taxes: { name: string; rate_bps: number; is_inclusive: boolean; tax_cents: number }[]
  notes: string | null
  terms: string | null
}

export interface Quotation {
  id: string
  quote_no: number
  /** e.g. QT-00042 */
  number: string
  status: QuotationStatus
  store_id: string
  store_name?: string | null
  customer_id: string | null
  customer?: Customer | null
  user_name?: string | null
  valid_until: string
  notes: string | null
  manual_discount: ManualDiscount | null
  subtotal_cents: number
  discount_cents: number
  tax_cents: number
  total_cents: number
  sale_id: string | null
  receipt_no?: number | null
  converted_at: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
  lines?: QuotationLine[]
  document?: QuotationDocument
}

// ---- Repairs ----
export type RepairStatus =
  | 'received'
  | 'diagnosing'
  | 'awaiting_approval'
  | 'waiting_parts'
  | 'in_progress'
  | 'ready'
  | 'collected'
  | 'cancelled'

export interface RepairLine {
  id: string
  variant_id: string
  name: string
  sku: string
  quantity: string
  unit_price_cents: number
  line_total_cents: number
  unit_type?: 'each' | 'weight' | null
  taxes?: { rate_bps: number; is_inclusive: boolean }[]
}

export interface RepairDocument {
  title: string
  business_name: string
  store: { name: string; address: string | null; phone: string | null }
  number: string
  received_at: string
  received_by: string | null
  status: RepairStatus
  customer: { name: string; phone: string | null }
  device: string
  serial_number: string | null
  fault: string
  accessories: string | null
  condition_notes: string | null
  estimate_cents: number | null
  promised_on: string | null
  advance_cents: number
  lines: { name: string; quantity: string; unit_price_cents: number; line_total_cents: number }[]
  total_cents: number
  balance_due_cents: number
  terms: string | null
}

export interface RepairJob {
  id: string
  job_no: number
  /** e.g. RJ-00042 */
  number: string
  status: RepairStatus
  store_id: string
  store_name?: string | null
  customer_id: string
  customer?: Customer | null
  user_name?: string | null
  technician_id: string | null
  technician_name?: string | null
  device_type: string
  brand: string | null
  model: string | null
  device: string
  serial_number: string | null
  fault: string
  accessories: string | null
  condition_notes: string | null
  diagnosis: string | null
  estimate_cents: number | null
  promised_on: string | null
  warranty_days: number | null
  total_cents: number
  advance_cents: number
  advance_used_cents: number
  unused_advance_cents: number
  balance_due_cents: number
  sale_id: string | null
  receipt_no?: number | null
  collected_at: string | null
  cancelled_at: string | null
  created_at: string
  lines?: RepairLine[]
  events?: { status: RepairStatus; note: string | null; user: string | null; created_at: string }[]
  advances?: {
    amount_cents: number
    method: 'cash' | 'card' | 'other'
    reference: string | null
    store: string | null
    user: string | null
    created_at: string
  }[]
  shop_warranty?: {
    sold_at: string | null
    warranty_ends_at: string | null
    under_warranty: boolean
  } | null
  document?: RepairDocument
}

// ---- Restaurants ----
export interface ModifierOption {
  id: string
  name: string
  /** Added to the item's price. */
  price_cents: number
  is_active: boolean
}

/** A group of add-ons or options, e.g. Size (pick 1) or Extras (any). */
export interface ModifierGroup {
  id: string
  name: string
  min_select: number
  /** null = any number */
  max_select: number | null
  options: ModifierOption[]
  items_count?: number
}

export interface DiningTable {
  id: string
  store_id: string
  name: string
  area: string | null
  seats: number | null
  position: number
  is_active: boolean
}

export type KitchenMode = 'printers' | 'screen' | 'both'

export interface KitchenTicket {
  id: string
  ticket_no: number
  station: string
  kind: 'order' | 'void'
  status: 'new' | 'preparing' | 'ready' | 'done'
  /** A takeaway or delivery order not paid yet: don't hand it over. */
  unpaid?: boolean
  created_at: string
  ready_at: string | null
  content: {
    order: string
    order_type: string
    table: string | null
    covers: number | null
    waiter: string | null
    round: number
    lines: { name: string; quantity: string; options: string[]; note: string | null }[]
  }
}

export type PromotionType = 'percent' | 'multi_buy' | 'buy_x_get_y'

export interface Promotion {
  id: string
  name: string
  type: PromotionType
  /** e.g. "3 for Rs 500.00" */
  summary: string
  percent_bps: number | null
  buy_quantity: number | null
  get_quantity: number | null
  bundle_price_cents: number | null
  starts_on: string | null
  ends_on: string | null
  /** ISO weekdays, 1 = Monday; null = every day */
  days_of_week: number[] | null
  /** null = all stores */
  store_ids: string[] | null
  is_active: boolean
  item_ids: string[]
  category_ids: string[]
}

export interface StockBatch {
  id: string
  store_id: string
  store: string | null
  variant_id: string
  name: string | null
  sku: string | null
  batch_no: string | null
  expires_on: string
  expired: boolean
  quantity: string
  received_quantity: string
}

export type VoucherState = 'active' | 'used' | 'expired' | 'void'

export interface Voucher {
  id: string
  code: string
  formatted_code: string
  kind: 'gift' | 'credit' | 'exchange'
  state: VoucherState
  initial_cents: number
  balance_cents: number
  expires_on: string | null
  customer?: { id: string; name: string; phone: string | null } | null
  store?: string | null
  created_at: string
  transactions?: {
    type: 'issued' | 'sold' | 'redeemed' | 'voided'
    amount_cents: number
    balance_after_cents: number
    method: string | null
    reference: string | null
    receipt_no: number | null
    user: string | null
    created_at: string
  }[]
}

// ---- Purchasing ----
export interface Supplier {
  id: string
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  tax_registration_no: string | null
  notes: string | null
  is_active: boolean
}

export type PurchaseOrderStatus =
  'draft' | 'ordered' | 'partial' | 'received' | 'closed' | 'cancelled'

/** Stock of a variant at one price in one store (multi_price): the current price, or old stock. */
export interface StockPrice {
  store_id: string
  store: string
  variant_id: string
  price_cents: number
  quantity: string
  current: boolean
  received_at: string | null
}

/** What happens to stock already held when a price changes. */
export type OldStockChoice = 'keep' | 'reprice'

export interface PurchaseOrderLine {
  id: string
  variant_id: string
  name: string | null
  sku: string | null
  tracks_serials: boolean
  tracks_expiry: boolean
  unit_type: 'each' | 'weight' | null
  /** Ingredients: stock unit and purchase pack. */
  base_unit?: BaseUnit | null
  item_pack_name?: string | null
  item_pack_size?: string | null
  /** Bought in packs: quantity, received and unit cost are per pack of `pack_size` base units. */
  in_packs?: boolean
  pack_name?: string | null
  pack_size?: string | null
  /** The item's selling price now (a delivery can bring a new one: multi_price). */
  price_cents: number | null
  quantity: string
  received_quantity: string
  outstanding: string
  unit_cost_cents: number
  line_total_cents: number
}

export interface PurchaseOrder {
  id: string
  po_no: number
  number: string
  status: PurchaseOrderStatus
  supplier: { id: string; name: string } | null
  store_id: string
  store_name: string | null
  expected_on: string | null
  total_cents: number
  ordered_at: string | null
  created_at: string
  notes?: string | null
  user_name?: string | null
  lines?: PurchaseOrderLine[]
  document?: {
    business_name: string
    vat_registration_no: string | null
    number: string
    date: string
    expected_on: string | null
    deliver_to: { name: string; address: string | null; phone: string | null }
    supplier: {
      name: string
      contact_person: string | null
      phone: string | null
      email: string | null
      address: string | null
      tax_registration_no: string | null
    } | null
    lines: {
      name: string | null
      sku: string | null
      quantity: string
      unit_cost_cents: number
      line_total_cents: number
    }[]
    total_cents: number
    notes: string | null
    prepared_by: string | null
  }
}

// ---- Stocktakes ----
export interface StocktakeLine {
  variant_id: string
  name: string | null
  sku: string | null
  barcodes: string[]
  unit_type: 'each' | 'weight' | null
  expected_quantity: string
  counted_quantity: string | null
  variance: string | null
  variance_cents: number | null
  adjusted_quantity: string | null
}

export interface Stocktake {
  id: string
  number: string
  status: 'counting' | 'completed' | 'cancelled'
  store_id: string
  store_name: string | null
  category: string | null
  note: string | null
  user_name: string | null
  created_at: string
  completed_at: string | null
  lines_count?: number
  counted_count?: number
  variance_cents?: number
  lines?: StocktakeLine[]
}

// ---- Transfers ----
export interface StockTransferLine {
  id: string
  variant_id: string
  name: string | null
  sku: string | null
  unit_type: 'each' | 'weight' | null
  quantity: string
  received_quantity: string | null
  serials: string[]
  received_serials: string[] | null
  value_cents: number | null
}

export interface StockTransfer {
  id: string
  number: string
  status: 'in_transit' | 'received' | 'cancelled'
  from_store_id: string
  from_store_name: string | null
  to_store_id: string
  to_store_name: string | null
  note: string | null
  sent_by_name: string | null
  received_by_name?: string | null
  lines_count: number
  created_at: string
  received_at: string | null
  lines?: StockTransferLine[]
}

// ---- Sales (back office) ----
export type SalePaymentMethod = 'cash' | 'card' | 'other' | 'account' | 'advance' | 'voucher'
export type SaleOrderType = 'dine_in' | 'takeaway' | 'uber_eats' | 'pickme'

interface NamedRef {
  id: string
  name: string | null
}

/** A row of GET /sales. */
export interface SaleSummary {
  id: string
  receipt_no: number
  completed_at: string
  store: NamedRef
  device: NamedRef
  user: NamedRef
  customer: { id: string; name: string | null; phone: string | null } | null
  order_type: SaleOrderType | null
  line_count: number
  subtotal_cents: number
  discount_cents: number
  service_charge_cents: number | null
  tax_cents: number
  total_cents: number
  rounding_cents: number
  amount_due_cents: number
  payments: { method: SalePaymentMethod; amount_cents: number }[]
  refunded_cents: number
}

/** The receipt as the till prints it (also used to reprint from the back office). */
export interface SaleReceipt {
  business_name: string
  vat_registration_no: string | null
  title: string | null
  store: { name: string; address: string | null; phone: string | null }
  header: string | null
  footer: string | null
  receipt_no: number
  completed_at: string
  cashier: string | null
  order_type: SaleOrderType | null
  order_name: string | null
  quotation_number: string | null
  repair: {
    number: string
    device: string
    serial_number: string | null
    warranty_days: number | null
    warranty_until: string | null
    advance_cents: number | null
  } | null
  customer: {
    name: string
    phone: string | null
    address: string | null
    tax_registration_no: string | null
  } | null
  lines: {
    name: string
    sku: string
    quantity: string
    unit_price_cents: number
    discount_cents: number
    line_total_cents: number
    serials: string[]
    warranty_months: number | null
    warranty_until: string | null
    modifiers: { name: string; price_cents: number }[]
    note: string | null
    promotions: { name: string; discount_cents: number }[]
  }[]
  subtotal_cents: number
  discount_cents: number
  service_charge_cents: number | null
  service_charge_bps: number | null
  tax_cents: number
  total_cents: number
  rounding_cents: number
  amount_due_cents: number
  taxes: {
    name: string
    rate_bps: number
    is_inclusive: boolean
    tax_cents: number
    on_service_charge?: boolean
  }[]
  account: { balance_cents: number } | null
  vouchers: { code_end: string; balance_cents: number }[]
  payments: {
    method: SalePaymentMethod
    amount_cents: number
    tendered_cents: number | null
    change_cents: number | null
    reference: string | null
  }[]
}

/** GET /sales/{id}. */
export interface SaleDetail extends Omit<SaleSummary, 'line_count' | 'payments'> {
  lines: {
    id: string
    name: string
    sku: string
    quantity: string
    returned_quantity: string
    unit_price_cents: number
    discount_cents: number
    tax_cents: number
    line_total_cents: number
    serials: string[]
    modifiers: { name: string; price_cents: number }[]
    note: string | null
  }[]
  payments: {
    method: SalePaymentMethod
    amount_cents: number
    tendered_cents: number | null
    change_cents: number | null
    reference: string | null
  }[]
  returns: {
    id: string
    completed_at: string
    refund_method: 'cash' | 'card' | 'other' | 'account' | 'voucher'
    refund_cents: number
    reason: string | null
    approved_by: string | null
    lines: { sale_line_id: string; quantity: string; refund_cents: number; restock: boolean }[]
  }[]
  receipt: SaleReceipt
}

/** One ingredient of a recipe, costed at the ingredient's last cost. */
export interface RecipeLine {
  ingredient_variant_id: string
  ingredient_item_id: string | null
  name: string | null
  base_unit: BaseUnit | null
  /** The ingredient was deleted: listed but no longer used up. */
  is_deleted: boolean
  quantity: string
  unit_cost_cents: number | null
  cost_cents: number | null
}

export interface Recipe {
  name: string
  price_cents: number
  lines: RecipeLine[]
  food_cost_cents: number
  /** Some ingredient has no cost yet, so the food cost is too low. */
  missing_cost: boolean
  /** Food cost as a share of the price (basis points); null without a price. */
  food_cost_bps: number | null
}

export interface VariantRecipe extends Recipe {
  variant_id: string
}

export interface OptionRecipe extends Recipe {
  modifier_option_id: string
}

export interface RecipeLineInput {
  ingredient_variant_id: string
  quantity: string
}

/** "Get a quote" request from the landing site (API DECISIONS #82). */
export type QuoteRequestStatus = 'new' | 'contacted' | 'closed'
export interface QuoteRequest {
  id: string
  /** retail = mytillo (shops), resto = mytillo resto (restaurants). */
  product: 'retail' | 'resto'
  plan: 'growth' | 'multi-store' | 'multi-outlet'
  name: string
  business_name: string
  phone: string
  email: string | null
  /** Shop types, or restaurant / cafe / bakery / bar for resto. */
  business_type: string | null
  message: string | null
  lang: 'en' | 'si' | 'ta'
  status: QuoteRequestStatus
  created_at: string
  updated_at: string
}
