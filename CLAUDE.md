# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Back-office web app for mytillo (tenant owners/managers, plus a super-admin area at `/admin`). Vue 3 + TypeScript, Vite, Pinia, Vue Router, Naive UI, Chart.js. It talks to the API in `../mytillo-pos-api`; that repo's `docs/DECISIONS.md` and `docs/openapi.json` are the contract.

## Landing site (rule)

Every feature added, changed or removed here must be reflected on the landing site (`../mytillo-pos-landing`) in the same piece of work: shop features go in `src/data/features.ts` (the Features page, by shop type), plus the home highlights, pricing rows and FAQ where they apply. The site is in English, Sinhala and Tamil: copy is typed `{ en, si, ta }`, so write all three (the type check fails otherwise). Describe only what ships today, check the claims against the code, and run the landing `make test` before pushing.

## Commands

Development runs in Docker (`.devcontainer/docker-compose.yml`); the container keeps its own `node_modules` volume, so run npm inside it, not on the host.

```bash
make start            # Vite dev server at http://localhost:5173 (port is fixed: the API's CORS allows it)
make test             # Vitest, single run
make type-check       # vue-tsc
make lint             # oxlint + eslint (both with --fix)
make build            # type-check + production build
make bash             # shell in the container
```

Single test file or test name:

```bash
docker compose -f .devcontainer/docker-compose.yml exec mytillo-pos-backoffice npx vitest run src/__tests__/router.spec.ts
docker compose -f .devcontainer/docker-compose.yml exec mytillo-pos-backoffice npx vitest run -t "blocks pages the role cannot use"
```

The API must be running (`cd ../mytillo-pos-api && make start`) for the app to work; unit tests mock it.

## Architecture

**The UI library is deliberately contained** so it can be swapped later. `src/api/`, `src/stores/`, `src/lib/` and `src/composables/` must not import Naive UI. Naive-specific code that isn't a template lives in `src/ui/` (theme, locale, `feedback.ts` for toasts/confirm dialogs/loading bar); screens call those helpers, not `useMessage`/`useDialog`.

**API access** (`src/api/`): `client.ts` is a fetch wrapper that throws `ApiError` (status, `code`, `fields`) for the API's `{error: {code, message, fields}}` shape and adds an Idempotency-Key to every write. `index.ts` creates two clients, `api` (back-office token) and `adminApi` (super-admin token), whose token getters and 401 handlers are wired to the session stores in `main.ts` via `configureSession()` to avoid import cycles. Endpoint functions and response types live in `endpoints.ts` and `types.ts`. `listAll()` loads every cursor page (limit 100) for small lists that feed selects.

**Sessions and permissions:** `stores/auth.ts` (tenant user) and `stores/admin.ts` (super admin) are separate and persist only the token and expiry. Login can return `select_tenant` when an email is in several businesses. `lib/permissions.ts` mirrors the API's roles table as capabilities (`catalog.manage`, `stock.view`, …). When the tenant is expired or suspended, `can()` only allows the read-only capabilities in `READ_ONLY_SAFE`. The API enforces everything; this only decides what the UI shows.

**Business types and features:** each tenant has a `business_type` and a list of enabled optional `features` (from `/me`). Use `auth.hasFeature('<key>')` to show or hide feature screens and fields (e.g. `weighed_goods` gates "Sold by weight" and the scale-barcode settings). Whole pages for a feature set `meta.feature` on the route (the guard sends other tenants to the forbidden page) and `feature` on the nav entry. Keep an existing record's data visible even when its feature is off (e.g. stock entry always asks for serials when the item tracks them). Feature keys are typed in `FeatureKey` (`api/types.ts`); labels live in `lib/businessTypes.ts`. The API enforces features; the UI only hides them.

**Routing** (`router/index.ts`): `createAppRouter(history)` builds the router plus guards (tests pass a memory history). Route `meta`: `requiresAuth`, `guestOnly`, `admin`/`adminGuestOnly`, `capability` (forbidden page if `auth.can()` fails), and `menu` (which sidebar entry to highlight). The guard loads `/me` once per token and sends suspended tenants to `/suspended`. Sidebar entries are defined in `layouts/AppLayout.vue` (`nav`) and filtered by capability; new screens need both a route and a nav entry.

**Screens:** lists use `composables/useCursorList` (cursor pagination, reloads when the query changes, ignores stale responses). Forms use `composables/useFormErrors`: 422 field errors stay on the form (`feedback()`/`status()` for inline fields, `unmatched()` for the rest via `FormErrors.vue`), other errors become toasts. Money is integer cents (`MoneyInput` edits rupees), quantities are 3-decimal strings, dates are shown in Asia/Colombo (`lib/dates.ts`, `todayInColombo()` for report ranges).

**Quotations** (`quotations` feature): list, editor and an A4 print page (`/quotations/:id/print`, outside the app layout, prints itself; `?noprint=1` skips the dialog). The editor previews totals with `src/lib/totals.ts`, a copy of the API's calculator pinned by `fixtures/totals.json` (copied from `../mytillo-pos-api/fixtures/`; update both when the rules change).

**Repairs** (`repairs` feature): list, job screen (`RepairEditView`: book-in form, then status with history, parts and labour at agreed prices, bill and advances) and an A4 job card (`/repairs/:id/print`). Every role can book in and update jobs; advances and collection happen at a till.

**Restaurants** (`restaurant` type): the Items list and item editor hide SKU, cost and barcodes (`retailFields` in `ItemEditView`; the API still generates SKUs). `modifiers` gives the Add-ons screen (`ModifierGroupsView`, groups with min/max and priced options) and the item editor's group list; `dine_in` gives the service charge settings and the order-type report. `src/lib/totals.ts` includes the service charge (totals rule 9). `dine_in` also adds Business → Tables (`TablesView`, quick add "1-10"), a kitchen station per category, and the `kitchen` printer role with a station. The kitchen display is `/kitchen` (`KitchenView`, full screen, outside the app layout): polls `/kitchen-tickets` every 4 s, beeps on new tickets, shows a red NOT PAID banner on tickets with `unpaid` (takeaway/delivery still open), remembers store/station/sound per device. `settings.kitchen_mode` (printers, screen, both) decides whether tills print tickets.

**Ingredients and recipes** (`ingredients` feature, restaurants; API decision #80): Catalog → Ingredients (`IngredientsView`: list with stock across branches, add/edit modal with base unit, optional purchase pack and cost per unit). Ingredients are items with `kind: 'ingredient'`; the Items page lists `kind=product` only and the item editor redirects ingredients to their page. Recipes: `RecipeEditor` (ingredient picker via `VariantPicker kind="ingredient"`, live food cost and % of price) on the item page per variant ("Use for all variants") and per add-on option (Add-ons → Recipe). Purchase orders order an ingredient with a pack in packs by default (`in_packs`, cost per pack); Stock → Receive can enter packs and converts to base units; stock screens show the base unit (`formatQuantity`/`roundQuantity` take it as a third argument) and Stock levels can filter menu items / ingredients. Reports: Ingredients used, Food cost. Helpers in `lib/ingredients.ts`.

**Promotions** (`promotions` feature): Pricing → Promotions (`PromotionsView`): % off, multi-buy or buy X get Y on items and categories, with dates, weekdays, stores and an on/off switch; the report has a Promotions tab. Tills apply them (the API's engine; see `../mytillo-pos-api/fixtures/PROMOTIONS.md`).

**Expiry dates** (`batches` feature): the item editor's "Expiry dates" switch; stock entry asks for the expiry date (and optional batch no.) of stock coming in, and offers a batch to take stock out of; Stock → Expiring (`ExpiringView`) lists batches by expiry with a write-off button, and the report has an Expiring tab.

**Vouchers** (`vouchers` or `exchanges` feature): `VouchersView` lists gift vouchers and store credit by state with a history drawer and cancel; Settings has the validity in months. Selling and spending happen at the tills. Businesses with exchanges but no gift vouchers (electronics) see it as "Store credit" (nav label and page title). A route's `meta.feature` and a nav entry's `feature` may list several keys: any one of them is enough (`auth.hasFeature` accepts an array).

**Old stock at old prices** (`multi_price` feature, retail types; API decision #79): receiving (Stock → Receive and purchase-order deliveries) has a selling price per line (`SellingPriceInput`, pre-filled with the current price); a different price asks whether the stock already held keeps its old price (default) or moves to the new one. The item page's variant dialog labels the price "Current price", lists "Prices in stock" per store with Edit and Merge (`/items/{id}/stock-prices`) and totals per store and for all stores, and asks the same question when the price changes on a variant holding stock (default: change all). Helpers in `lib/stockPrices.ts`. Only for items that track stock, sell in units and have no serials.

**Item page stock:** for items that track stock, the variant table has an "In stock" column (all stores the user can see, from `/stock?item_id=`, summed exactly by `sumQuantities`/`stockByVariant` in `lib/stockPrices.ts`).

**Size grid** (`size_grid` feature): the item page shows `VariantStockGrid` (stock per size × colour for a store, with a Receive switch that posts one stock receipt); `lib/variantGrid.ts` matches the till's copy.

**Sales** (core, owners and managers like Reports): `SalesView` lists completed sales (filters: business-date range, receipt no. that searches every date, store, cashier, payment method, order type, returned) with a CSV download; a row opens a drawer with lines, returned quantities, payments and returns. `/sales/:id/print` (`SalePrintView`, outside the app layout) prints the API's `receipt` as a COPY on A4 or, with `?size=receipt`, 80 mm paper (the `@page` size is a style tag added for that page only). Labels and helpers in `lib/sales.ts`.

**Keep in step with the till:** the till has a copy of `SalePrintView`'s A4 layout for ordinary (inkjet/laser) printers: `receiptPage()` in `../mytillo-pos-terminal/src/shared/pages.ts`, as an HTML string on A5. Any change to what the receipt page shows or how (fields, order, labels, styles) must be made there too, and the reverse. Printers with `connection: system` are those ordinary printers (`PrintersView` offers them for receipts and kitchen tickets; no language, paper width or drawer).

**Purchasing** (core): Purchasing → Suppliers and Purchase orders (`views/purchasing`): draft, mark ordered, receive deliveries in a dialog (quantities, serials, expiry dates), close or cancel, and an A4 print page (`/purchase-orders/:id/print`). Capabilities `purchasing.view`/`purchasing.manage`; receiving also needs `stock.manage`.

**Stocktakes** (core): Stock → Stocktakes (`StocktakesView`, `StocktakeView`): start for a store (optionally one category), scan codes (each scan adds 1; `lib/stocktakes.ts` matches barcode then SKU) or type counts, filter not counted / differences, then complete (optionally zeroing uncounted items) or cancel.

**Transfers** (core): Stock → Transfers (`TransfersView`, `TransferCreateView`, `TransferView`): send from one of your stores to any store (`/transfers/destinations` lists them all), serials typed per line (`lib/transfers.ts` `parseSerials`); the receiving store ticks the serials or enters the quantities that arrived (the rest is lost in transit); the sending store can cancel while in transit. Serial numbers can be `in_transit`.

## Naive UI pitfalls (already hit once)

- **Never set `precision` on `NInputNumber`.** With `precision` it only commits its value on blur, so a button disabled until the field has a value can't be clicked straight after typing. Round in code instead (`rupeesToCents`, `percentToBps`, `roundQuantity`).
- A tab bar without panels uses `NTab`; `NTabPane` with no content renders no labels.
- Default "Please Input/Select" placeholders are blanked in `src/ui/locale.ts`; pass explicit placeholders where needed.

## Tests

Vitest + jsdom in `src/__tests__/`. `helpers.ts` has `mockApi({'METHOD /path': handler})` (stubs global fetch, paths without `/v1`) plus `user()`/`tenant()` fixtures. Router tests create a fresh router per test with `createAppRouter(createMemoryHistory())`.
