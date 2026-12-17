# Baseline HTTP contract

The route table below contains 89 endpoints. Round 2 changes and frontend integration requirements are documented after the table.

Source commit 3a4f5c1. Production adds /api globally. The adjacent frontend checkout calls GET /health relative to VITE_API_BASE_URL in src/shared/api/health.ts. The backend integration suite exercises the larger client workflows. See original controller return values and feature types at the source commit for nested response shapes. Auth/me and account/overview serialize JSON null for guests. Password reset GET serves HTML with Cache-Control no-store.

| Method | Path | Success status | Request bindings | Original owner |
|---|---|---|---|---|
| DELETE | /api/account/addresses/:id | 204 | Param id string | AccountController |
| GET | /api/account/allergies | 200 |  | AccountController |
| GET | /api/account/overview | 200 |  | AccountController |
| GET | /api/add-on-products | 200 |  | CatalogController |
| GET | /api/admin/catalog-system | 200 |  | AdminCatalogController |
| GET | /api/admin/consultations | 200 |  | CareController |
| GET | /api/admin/dashboard | 200 | Query delivery_date string (YYYY-MM-DD); optional kpi_month string (YYYY-MM) | DashboardController |
| GET | /api/admin/delivery-dispatch | 200 | Query delivery_date string | FulfillmentController |
| GET | /api/admin/orders | 200 |  | CareController |
| GET | /api/admin/planning | 200 | Query delivery_date string | DashboardController |
| GET | /api/admin/procurement-inventory | 200 |  | InventoryController |
| GET | /api/admin/production-packing | 200 | Query delivery_date string | FulfillmentController |
| GET | /api/admin/refunds | 200 |  | CareController |
| GET | /api/admin/support-cases | 200 |  | CareController |
| GET | /api/auth/me | 200 |  | AccountController |
| GET | /api/auth/reset-password | 200 |  | PasswordController |
| GET | /api/catalog | 200 |  | CatalogController |
| GET | /api/consultations/me | 200 |  | SupportController |
| GET | /api/delivery-zones | 200 |  | CatalogController |
| GET | /api/health | 200 |  | HealthController |
| GET | /api/orders/:code | 200 | Param code string | OrdersController |
| GET | /api/orders/:code/checkout | 200 | Param code string | OrdersController |
| GET | /api/orders/me | 200 |  | OrdersController |
| GET | /api/packages | 200 | Query featured string | CatalogController |
| GET | /api/shipping/quote | 200 | Query delivery_zone_id string | CatalogController |
| GET | /api/support-cases/eligible-deliveries | 200 |  | SupportController |
| GET | /api/support-cases/me | 200 |  | SupportController |
| GET | /api/tdee/bootstrap | 200 |  | AccountController |
| PATCH | /api/account/addresses/:id/default | 200 | Param id string | AccountController |
| PATCH | /api/account/profile | 200 | Body  UpdateUserProfileRequest | AccountController |
| PATCH | /api/admin/delivery-zones/:id/toggle | 204 | Param id string | AdminCatalogController |
| PATCH | /api/admin/packings/:id/items/:item | 204 | Param id string; Param item string; Body mode string | FulfillmentController |
| PATCH | /api/admin/purchase-orders/:id/prices | 200 | Param id string; Body items [{purchase_order_item_id, unit_price}] | InventoryController |
| PATCH | /api/admin/suppliers/:id/toggle | 200 | Param id string | InventoryController |
| PATCH | /api/admin/system-settings/:id | 200 | Param id string; Body setting_value string | AdminCatalogController |
| PATCH | /api/admin/users/:id | 204 | Param id string; Body  Partial<UserInput> | UsersController |
| PATCH | /api/orders/:code/delivery-schedule | 200 | Param code string; Body start_delivery_date string | OrdersController |
| POST | /api/account/addresses | 201 | Body  AddressUpsertRequest | AccountController |
| POST | /api/admin/add-ons | 201 | Body  actions.UpsertAdminAddOnPayload | AdminCatalogController |
| POST | /api/admin/consultations/:id/reply | 201 | Param id string; Body reply string | CareController |
| POST | /api/admin/deliveries/:id/retry-book | 204 | Param id string | FulfillmentController |
| POST | /api/admin/dishes | 201 | Body  actions.UpsertAdminDishPayload | AdminCatalogController |
| POST | /api/admin/inventory/discard | 204 | Body  DiscardLotPayload | InventoryController |
| POST | /api/admin/inventory/issue-fefo | 204 | Body  IssueFefoPayload | InventoryController |
| POST | /api/admin/orders/:id/cancel | 201 | Param id string; Body  Bank&{reason:string} | CareController |
| POST | /api/admin/packages | 201 | Body  actions.UpsertAdminPackagePayload | AdminCatalogController |
| POST | /api/admin/packings/:id/complete | 204 | Param id string; Body cold_storage_slot_id string | FulfillmentController |
| POST | /api/admin/planning/cutoff | 201 | Body delivery_date string | DashboardController |
| POST | /api/admin/production-batches/:id/portioned | 204 | Param id string | FulfillmentController |
| POST | /api/admin/production-batches/:id/qc | 201 | Param id string; Body  {core_temp_c:number;qc_note:string} | FulfillmentController |
| POST | /api/admin/purchase-orders | 201 | Body  CreateManualPoPayload | InventoryController |
| POST | /api/admin/purchase-orders/:id/approve | 201 | Param id string | InventoryController |
| POST | /api/admin/purchase-orders/:id/receive | 201 | Param id string; Body  ReceivePoPayload | InventoryController |
| POST | /api/admin/purchase-orders/:id/send | 201 | Param id string | InventoryController |
| POST | /api/admin/purchase-orders/:id/shortage | 201 | Param id string; Body  {strategy:'EMERGENCY_PO'&#124;'SHORTAGE_P6'} | InventoryController |
| POST | /api/admin/refunds/:id/:action | 201 | Param id string; Param action string; Body reason string | CareController |
| POST | /api/admin/suppliers | 201 | Body  CreateSupplierPayload | InventoryController |
| POST | /api/admin/support-cases/:id/resolve | 201 | Param id string; Body  Bank&{decision:string;delivery_failed_reason?:'CARRIER_FAULT'&#124;'KITCHEN_FAULT'&#124;'CUSTOMER_ABSENT'} | CareController |
| POST | /api/admin/users | 201 | Body  CreateUserInput (password required) | UsersController |
| POST | /api/admin/weekly-menus | 201 | Body  actions.UpsertWeeklyMenuPayload | AdminCatalogController |
| POST | /api/admin/weekly-menus/:id/publish | 204 | Param id string | AdminCatalogController |
| POST | /api/auth/forgot-password | 201 | Body email string | PasswordController |
| POST | /api/auth/login | 201 | Body  LoginRequest | AccountController |
| POST | /api/auth/logout | 204 |  | AccountController |
| POST | /api/auth/register | 201 | Body  RegisterRequest | AccountController |
| POST | /api/auth/reset-password | 201 | Body  {password:string;token:string} | PasswordController |
| POST | /api/consultations | 201 | Body  CreateConsultationRequest | SupportController |
| POST | /api/orders | 201 | Body  CreateOrderRequest | OrdersController |
| POST | /api/orders/:code/cancel | 201 | Param code string; Body  {reason?: string;refund_bank_bin?: string;refund_account_no?: string;refund_account_name?: string} | OrdersController |
| POST | /api/orders/:code/payment-link | 201 | Param code string | OrdersController |
| POST | /api/payments/:code/expire | 201 | Param code string | OrdersController |
| POST | /api/payments/:code/simulate-paid | 201 | Param code string | OrdersController |
| POST | /api/reviews | 201 | Body  SubmitReviewRequest | OrdersController |
| POST | /api/support-cases/complaints | 201 | Body  SubmitComplaintRequest | SupportController |
| POST | /api/tdee/calculate | 201 | Body  TdeeSurveyInput | AccountController |
| POST | /api/tdee/reset | 204 |  | AccountController |
| POST | /api/webhooks/carrier/simulate | 201 | Body  {order_delivery_id:string;event:SimulatedWebhookEvent} | FulfillmentController |
| POST | /api/webhooks/sepay | 200 | Header authorization string; Body SepayWebhookEvent (validated by SepayWebhookDto) | WebhooksController |
| PUT | /api/account/addresses/:id | 200 | Body  AddressUpsertRequest; Param id string | AccountController |
| PUT | /api/account/customer-profile | 200 | Body  UpdateCustomerProfileRequest | AccountController |
| PUT | /api/admin/add-ons/:id | 200 | Param id string; Body  actions.UpsertAdminAddOnPayload | AdminCatalogController |
| PUT | /api/admin/dishes/:id | 200 | Param id string; Body  actions.UpsertAdminDishPayload | AdminCatalogController |
| PUT | /api/admin/dishes/:id/recipe | 204 | Param id string; Body recipe_items RecipeItemRow[] | AdminCatalogController |
| PUT | /api/admin/packages/:id | 200 | Param id string; Body  actions.UpsertAdminPackagePayload | AdminCatalogController |
| PUT | /api/admin/suppliers/:id | 200 | Param id string; Body  CreateSupplierPayload | InventoryController |
| PUT | /api/admin/support-cases/:id/refund-account | 200 | Param id string; Body  Bank | CareController |
| PUT | /api/admin/users/:id | 200 | Param id string; Body  UserInput | UsersController |
| PUT | /api/admin/weekly-menus/:id | 200 | Param id string; Body  actions.UpsertWeeklyMenuPayload | AdminCatalogController |
| PUT | /api/support-cases/:id/refund-account | 200 | Param id string; Body  SubmitRefundAccountRequest | SupportController |

## Round 2 backend fixes — 2026-12-16

### Roles

- `GET /api/admin/production-packing`: ADMIN, KITCHEN, PACKER, **WAREHOUSE**. The response shape remains the same; warehouse already has customer dispatch access through `delivery-dispatch`.
- `POST /api/admin/refunds/:id/:action`: **ADMIN only** for `approve`, `reject`, `retry`, and `reconcile`. CSKH retains case processing and refund read access; it cannot call these four refund actions. Non-admin requests return 403 before modifying data.
- Refund payout behavior remains simulated. Approve/retry/reconcile require `ENABLE_PAYMENT_SIMULATION=true`; this change does not introduce real bank payouts.

### Production QC and material snapshots

At cutoff each batch stores the recipe's net required quantities (per-portion quantity × portion factor × planned portions) in `production_batch_requirements`. Procurement still includes the configured BOM waste allowance. Later recipe edits do not change these requirements.

`GET /api/admin/production-packing` adds `material_requirements` to each batch; each material lot adds `ingredient_id`. Batches also expose nullable `qc_checked_at` independently of `cooked_at`.

QC still accepts `{ "core_temp_c": 4, "qc_note": "Đã kiểm tra" }`. It requires an IN_PROGRESS or QC_PASSED batch, a recipe snapshot, and sufficient issued quantities for every required ingredient. The first accepted QC attempt records `cooked_at` (including a temperature failure); re-QC updates `qc_checked_at` and preserves `cooked_at`. The existing endpoint treats this first accepted attempt as the cooking-time record; it cannot independently verify when physical cooking occurred.

Expiry is the earliest of cooking date + shelf life, all issued lot expiry dates, and any previously recorded batch expiry. Date boundaries use `Asia/Ho_Chi_Minh`. QC refuses expiry before the delivery date or before today. It never assigns a future cooking date or extends an existing expiry. Temperature >5°C returns `passed:false` and keeps the batch IN_PROGRESS. PORTIONED batches reject further QC.

Business conflicts return HTTP 409 with a stable `code` and Vietnamese `message`:

| Code | Meaning / additional fields |
|---|---|
| `BATCH_NOT_READY_FOR_QC` | Batch has not started or is already portioned |
| `BATCH_RECIPE_MISSING` | Missing recipe snapshot; operations must review the plan |
| `BATCH_MATERIALS_INCOMPLETE` | `missing_ingredients`: ingredient_id, required_qty, issued_qty |
| `BATCH_LOT_EXPIRY_MISSING` | An issued ingredient lot lacks expiry |
| `BATCH_EXPIRY_BEFORE_DELIVERY` | `expiry_date`, `delivery_date`, `earliest_cook_date` (calendar-day lower bound; lot expiry can still prevent production) |
| `BATCH_NOT_READY_FOR_PORTIONING` | QC/cooking/expiry prerequisites not met |

Migration `ProductionQualityRequirements1797400000000` adds the snapshot table and nullable QC timestamp. Existing batches receive a one-time snapshot of the recipe present at migration time, which cannot prove the historical recipe; operators should review legacy plans. Existing status, cooking dates and expiry dates are preserved. Batches without a recipe remain blocked until their production plan is corrected. Expired historical batches must not be “repaired” by re-QC or by editing expiry.

### Purchase-order pricing

Automatically generated POs remain DRAFT with `unit_price:null`. Purchase-order responses expose `pricing_status` (`MISSING_PRICE` / `PRICED`) and `estimated_total_vnd` (null until all prices are valid). Planning's PO summaries use the actual persisted PO status and the same pricing calculation. Frontends must render null as unknown, not as zero-cost procurement.

New **ADMIN-only** endpoint `PATCH /api/admin/purchase-orders/:id/prices` (200):

```json
{
  "items": [
    { "purchase_order_item_id": "existing-po-line-id", "unit_price": 45000 }
  ]
}
```

The body may update a subset of lines. The list must be nonempty, contain unique line IDs belonging to this PO, and use integer VND prices from 1 to 999999999999. Null, zero, negative, fractional and string prices return 400. Only DRAFT POs may be priced (409 otherwise). No partial writes occur on invalid input. There is no inferred supplier/reference price and no zero-price/free-goods policy.

Approve and send return **409 `PO_PRICE_REQUIRED`** until every line has a valid price. Sending also checks legacy APPROVED POs to prevent bypass. The pricing endpoint must be wired into the frontend before approving an automatically generated draft. Manual PO creation requires the same positive-price range. The estimated total is the rounded sum of quantity × unit price in VND.

### Dashboard and planning metadata

- All six percentage KPIs are implemented; formulas, time windows, and response metadata are documented in [Dashboard KPI contract](#dashboard-kpi-contract). A null KPI means its ratio cannot be calculated from the available data, not zero or success. Do not compare a null KPI to a threshold or display a success badge.
- Planning adds `bom_waste_pct`. Open plans use the current setting; locked plans derive it from their persisted material yield. FE should replace the hard-coded “+3%” label with this value.
- Cutoff messages are Vietnamese, including idempotent repeat responses.

### Dashboard KPI contract

This section describes the current implementation in [DashboardService](../src/dashboard/dashboard.service.ts), [KPI helpers](../src/dashboard/kpi.ts), and [DashboardController](../src/dashboard/dashboard.controller.ts), superseding the earlier deferred-KPI notes.

**Request:** `GET /api/admin/dashboard?delivery_date=2026-12-16&kpi_month=2026-12` (ADMIN only).

- `delivery_date` is required and must be a valid calendar date in `YYYY-MM-DD` format. Let D denote this date.
- `kpi_month` is optional, in `YYYY-MM` format, and defaults to the current month in `Asia/Ho_Chi_Minh`, independently of D. It controls AOV and its previous-month comparison only, not the six percentage KPIs.
- Invalid date or month values return HTTP 400. Timestamp-based day/month boundaries use `Asia/Ho_Chi_Minh`.
- Rolling windows include D: 30 days means D-29 through D; 90 days means D-89 through D. These are calendar days, not business days.

#### Six percentage KPIs

Every formula below is multiplied by 100. Ratios retain full precision; the backend does not round them.

| Response key | Numerator | Denominator | Window |
|---|---|---|---|
| `food_cost_pct` | Ingredient cost for the delivery plan: actual usage if present, otherwise planned cost | Allocated package revenue plus addon revenue for eligible deliveries, excluding shipping | D |
| `material_waste_pct` | Value of stock movements with reason `DISCARD_EXPIRED` or `DISCARD_DAMAGED` | Value of movements with reason `ISSUE_TO_KITCHEN`, `DISCARD_EXPIRED`, or `DISCARD_DAMAGED` | 30 days by `moved_at` |
| `packing_error_pct` | Distinct eligible deliveries with a missing packing item or a non-rejected missing/wrong-item complaint | Distinct deliveries with status `PACKED`, `OUT_FOR_DELIVERY`, `DELIVERED`, or `FAILED` | D by `delivery_date` |
| `on_time_delivery_pct` | Distinct delivered deliveries with an active shipment's `DELIVERED` event on D between 06:00 and 08:00 inclusive | Distinct deliveries with status `DELIVERED` or `FAILED` | D by `delivery_date` |
| `reorder_rate_pct` | Customers with at least two distinct paid, non-cancelled orders within the window | Customers with at least one such order within the window | 90 days by order `placed_at` |
| `support_sla_48h_pct` | Complaints with status `RESOLVED` or `REJECTED`, a non-null `resolved_at`, and resolution duration <=48 hours | Complaints resolved/rejected with a non-null `resolved_at`, plus complaints still `OPEN` and older than 48 hours at the end of D | 30 days by complaint `created_at` |

Calculation details:

- **Food cost:** actual cost is `SUM(batch_material_lots.used_qty * unit_cost)` for batches belonging to D's plan. Only when no actual material rows exist does the calculation fall back to `SUM(delivery_day_plan_materials.gross_qty * unit_cost)`. Actual unit cost comes from the inventory lot's purchase-order item; if absent, it falls back to the latest received lot with a known price for the same ingredient. Planned pricing prefers the latest priced lot whose PO is `PARTIALLY_RECEIVED` or `RECEIVED`, otherwise the latest priced lot. Any missing unit cost in the selected actual/planned source makes cost unavailable; there is no partial-cost result.
- **Food revenue:** eligible orders have a `PAID` payment and are not `CANCELLED`; cancelled deliveries are excluded. Each delivery contributes `package_price / total_number_of_deliveries_in_the_order`, plus `SUM(quantity * unit_price)` for its `ADDON` items matched by `day_sequence`. The allocation divisor includes all deliveries in the order. Shipping is excluded and refunds are not deducted from this denominator. The current revenue loop processes only the five-business-day volume window, so a weekend D contributes no revenue and the food-cost ratio is null.
- **Waste:** values are monetary (`qty * unit_cost`), not physical quantities. Unit-cost fallback is the same as actual food cost. The denominator is kitchen issues plus discards, not inventory receipts. A missing unit cost on any included movement makes the ratio unavailable.
- **Packing:** a delivery is erroneous if any associated packing item has `is_missing`, or it has a `COMPLAINT` with reason `MISSING_ITEM`/`WRONG_ITEM` and status other than `REJECTED`. An open complaint already counts. Multiple errors on one delivery count once.
- **Delivery:** the time window is fixed at 06:00-08:00 local time. Deliveries still in progress are excluded from the denominator; failed deliveries are included.
- **Reorder:** the window uses order placement time, not payment time. Eligibility requires a `PAID` payment; this query does not exclude orders based on refunds.
- **Support:** rejected complaints count as handled. Open complaints not yet older than 48 hours are excluded from the denominator. The age cutoff is midnight immediately after D, not the current instant. The query reads current statuses and resolution timestamps; it does not reconstruct a historical status snapshot or restrict resolution timestamps to D.
- Latest-price fallbacks are not bounded by D, so historical cost results can change after later receipts or price updates.

#### AOV and response metadata

- `kpi.aov_vnd` is the selected month's net paid amount divided by its eligible paid-payment row count. Net amount is payment amount minus associated `SUCCEEDED` refunds. The query includes `PAID` payments on non-cancelled orders, excludes fully refunded payments, and selects the month by `paid_at`. Refund amounts are not restricted to the selected month. The SQL counts payment rows rather than `COUNT(DISTINCT order_id)`.
- `kpi_metrics.aov_vnd` exposes `numerator`, `denominator`, `value`, and previous-month `base_numerator`, `base_denominator`, `base_value`. `kpi_metrics.aov_growth_pct` is `(current_AOV - previous_AOV) / previous_AOV * 100`; it is null when either AOV is unavailable or the previous AOV is nonpositive.
- `kpi_period` contains `start_date`, `end_date`, and `timezone: 'Asia/Ho_Chi_Minh'` for the selected **AOV month only**. It is not the reporting period for all six percentage KPIs.
- `kpi` exposes the six nullable percentage values. `kpi_metrics` exposes each ratio's `numerator`, `denominator`, and nullable `rate_pct`; food cost additionally exposes nullable `cost_vnd` and `cost_source`.
- A denominator <=0 produces `null`, not zero. Missing food-cost data or missing ingredient prices also produce null ratios; in those unavailable-cost cases the ratio helper returns placeholder `numerator: 0, denominator: 0`, not measured zero cost.

| `kpi_status` key | Returned status |
|---|---|
| `food_cost_pct` | `ACTUAL`, `ESTIMATED`, `MISSING_UNIT_COST`, or `NO_DATA` |
| `material_waste_pct` | `MISSING_UNIT_COST` when any included movement lacks a price; otherwise `ROLLING_30_DAYS` |
| `packing_error_pct`, `on_time_delivery_pct` | `DAY` |
| `reorder_rate_pct` | `ROLLING_90_DAYS` |
| `support_sla_48h_pct` | `ROLLING_30_DAYS` |
| `aov_vnd` | `PAID_AMOUNT_MINUS_SUCCEEDED_REFUNDS` |

These statuses describe the source or calculation window, not whether a KPI meets a target. A window status can accompany a null ratio when its denominator is zero. `NOT_IMPLEMENTED` is no longer emitted for these KPIs.

**Data access:** each dashboard request executes seven parameterized raw SQL aggregate queries (AOV plus six KPIs) through TypeORM `EntityManager.query`, launched with `Promise.all`. The [PostgreSQL DataSource](../src/database/data-source.ts) uses the `pg` driver underneath; the dashboard does not call `pg.Pool.query` directly. Additional queries load paid orders, packages, and plan status. SQL computes aggregates; TypeScript computes the final ratios and allocated revenue. This path has no KPI cache or precomputed KPI table, and the dashboard request does not wrap all reads in one shared transaction snapshot.

## Staff passwords and catalog seed — 2026-12-15

`POST /api/admin/users` (ADMIN, 201) now requires `password` in addition to `email`, `full_name`, `role_code`, and `status`. The password must be a string of 8–256 characters; it is not trimmed. Missing, null, empty, non-string or out-of-range passwords return 400. The account can log in immediately when ACTIVE. Passwords are hashed with the existing scrypt credential format and neither plaintext nor hash is returned. No invitation email is sent and SMTP is not required.

```json
{
  "email": "staff@example.test",
  "full_name": "Nhân viên CSKH",
  "phone": null,
  "role_code": "CSKH",
  "status": "ACTIVE",
  "password": "ExampleStaffPassword123!"
}
```

`PUT /api/admin/users/:id` (ADMIN, 200) accepts the same full profile payload with **optional** `password`. Omit the field to preserve the password; sending an empty string or null is invalid. Changing the password also removes outstanding reset tokens and all sessions for that account in the same transaction, including the caller's sessions if an admin changes their own password. Other updates retain the existing session-revocation behavior. The response remains the public user object.

`PATCH /api/admin/users/:id` (ADMIN, 204) remains a role/status operation. Supplying `password` returns 400 with instructions to use PUT. Existing self-demotion/self-lock protections remain in place.

Compatibility: the old FE create-user form must add `password`; requests without it now return 400. To recover a previously created staff account, use PUT with the complete profile and a new password, or the existing forgot-password flow with SMTP configured.

Catalog seed adds demo ingredient quantities for the eight built-in dishes in development/test and repairs their missing recipes on a repeated seed. It preserves existing recipes and skips dishes whose names were changed. Ingredients are reused by name; conflicting units abort and roll back the seed rather than mixing units. In production, demo recipes are excluded and new menus stay unpublished by default. Existing menus remain untouched. Quantities are demo fixtures in kg per standard portion; they need kitchen review before operational use. Run the rebuilt seed command once against an existing development database to backfill legacy empty recipes; no schema migration is needed.

The earlier deferral of the six dashboard percentage KPIs is superseded by the implemented [Dashboard KPI contract](#dashboard-kpi-contract). Null rendering remains necessary for unavailable data; this documentation update does not change frontend behavior.

## SePay webhook

Added after the original baseline: `POST /api/webhooks/sepay` receives payment notifications from SePay, not the frontend. It requires `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>` and returns HTTP 200 with `{ "success": true, "received": true, "processed": true }` when payment is confirmed. Duplicate and ignored events also return HTTP 200 with `processed: false` and either `duplicate: true` or a `reason`. See `src/webhooks/sepay.dto.ts` and `src/webhooks/sepay.types.ts` for payload validation and response types. The route table now contains 88 endpoints; the historical frontend consumer list below is unchanged.

### Request and processing

Required configuration: `SEPAY_WEBHOOK_API_KEY`, `SEPAY_ACCOUNT_NUMBER`. Optional `SEPAY_TRANSFER_PREFIX` defaults to `DH`. This endpoint uses its own API key authentication, not a customer/staff Bearer session. Authentication runs before payload validation.

Example JSON (synthetic values):

```json
{
  "id": "audit-event-1",
  "accountNumber": "0000000000",
  "transferType": "in",
  "transferAmount": 125000,
  "code": "DH1712345678901",
  "content": "Thanh toan DH1712345678901",
  "referenceCode": "audit-bank-ref-1"
}
```

Required fields are `id`, `accountNumber`, `transferType`, and `transferAmount`. ID accepts a nonnegative safe integer or a trimmed 1–128 character string containing letters, digits, `.`, `_`, `:`, or `-`. Amount accepts a nonnegative safe integer or a digit string; an incoming event with a matching account and extracted payment code must then have a positive safe-integer amount. Optional fields include `gateway`, `transactionDate`, `subAccount`, `code`, `content`, `description`, and `referenceCode` (maximum 255 characters). Additional properties are accepted; `accumulated` is not used for confirmation.

`accountNumber` must match the configured main bank account, even when `subAccount` is present. Payment codes are extracted from `code` and `content`, with PostgreSQL bigint bounds checked. A full code in `content` is preferred when the extracted `code` is a truncated prefix of it. The stored transaction reference is the trimmed `referenceCode`, falling back to `SEPAY-<id>`.

The repository takes a shared planning advisory lock and locks the related user, order and payment rows. Confirmation requires `payments.status = UNPAID`, `orders.status = PLACED`, an exact amount match, an unexpired payment, and no delivery date already present in `delivery_day_plans`. It atomically updates the payment to `PAID` and order to `CONFIRMED`. A unique constraint on `payments.transaction_ref` also prevents the same reference being stored on two payments. Real concurrent database behavior was not exercised in the local audit below.

### Responses

| Outcome | HTTP status | Body / behavior |
|---|---|---|
| Payment confirmed | 200 | `{"success":true,"received":true,"processed":true}` |
| Same paid payment and transaction reference | 200 | `{"success":true,"received":true,"processed":false,"duplicate":true}`; no second email |
| Ignored event | 200 | `{"success":true,"received":true,"processed":false,"reason":"..."}` |
| Missing or invalid API key header, with server key configured | 401 | Nest error response |
| Invalid payload or invalid positive amount at the processing stage | 400 | Nest error response |
| Missing server API key or receiving account | 503 | Nest error response; receiving account is checked after authentication and payload validation |
| Order update conflict or database uniqueness conflict | 409 | Transaction rolled back; not a successful acknowledgement |

Ignored reasons: `not_incoming`, `unexpected_account`, `payment_code_missing`, `payment_not_found`, `payment_not_pending`, `amount_mismatch`, `payment_expired`, `delivery_plan_locked`, `duplicate_transaction_ref`. Database/infrastructure failures may still produce 5xx responses.

HTTP 200 with `success: true` acknowledges receipt; only `processed: true` means this request confirmed payment. Ignored events are logged but are not saved to a webhook inbox or reconciliation queue. The application does not automatically retry them. Payment email is started only after a successful database transaction and is best-effort.

Related checkout responses (`POST /api/orders`, `GET /api/orders/:code/checkout`, `POST /api/orders/:code/payment-link`) include `payment_instruction`. It is `null` unless both `SEPAY_BANK_CODE` and `SEPAY_ACCOUNT_NUMBER` are configured; otherwise it contains `bank_code`, `bank_name`, `account_number`, `account_name`, `transfer_content`, `amount`, and `qr_url`. `SEPAY_ACCOUNT_NAME` is optional. Generating instructions does not prove that the webhook API key or SMTP is configured.

## Mail and password-reset API

`MailModule` exports an internal `MailService` and registers no HTTP controller. There is no `/api/mail` endpoint, email delivery-status API, or resend-payment-email API in the current application. The HTTP entry points related to mail are the three password routes below and the SePay webhook above. Payment simulation does not send a payment confirmation email.

| Endpoint | Access / request | Successful response |
|---|---|---|
| `POST /api/auth/forgot-password` | Public; JSON `{"email":"customer@example.test"}` | 201; `{"email":"customer@example.test","message":"Nếu tài khoản đang hoạt động, hướng dẫn sẽ được gửi qua email."}` |
| `GET /api/auth/reset-password` | Public; reset token supplied in the URL fragment `#<token>` | 200 HTML form; `Cache-Control: no-store`; copies the fragment into a hidden field and removes it from the address bar |
| `POST /api/auth/reset-password` | Public; JSON or form-urlencoded fields `password`, `token` | 201; `{"message":"Đã đổi mật khẩu. Vui lòng đăng nhập lại."}` |

Forgot-password trims and lowercases the email. Invalid email returns 400. Missing `SMTP_HOST`, `MAIL_FROM`, or `PUBLIC_API_URL` returns 503, as does an SMTP send failure. For unknown/inactive accounts and requests suppressed by the account's one-minute issuance cooldown, it returns the same 201 message without sending mail. A successful HTTP response therefore does not guarantee an email was sent or delivered to an inbox.

For an active account, the service creates a random 32-byte token encoded as 64 hexadecimal characters, stores only its SHA-256 digest, and sets a 20-minute expiry. The reset URL is `<PUBLIC_API_URL>/auth/reset-password#<token>`; `PUBLIC_API_URL` must include the `/api` prefix for this deployment. If SMTP sending fails, the newly issued token is discarded.

Reset accepts passwords of 8–256 characters. The implementation checks the token with `^\w{64}$`; clients should send the exact token from the email as a string. Invalid, expired or already consumed tokens return 400. On success, one transaction removes the reset token, removes the account's existing sessions, and changes its password. The GET form does not itself validate the token or query the database. See the audit finding below for a malformed token type that currently returns 500.

SMTP uses `SMTP_HOST`, `SMTP_PORT` (default 587), `MAIL_FROM`, and optional `SMTP_USER`/`SMTP_PASSWORD`. Port 465 uses implicit TLS; other ports require STARTTLS. Connection/greeting timeouts are 10 seconds and socket timeout is 15 seconds. Configuration detection checks only nonempty host and sender; it does not verify credentials or SMTP connectivity. Templates include plain text and HTML, with dynamic HTML values escaped.

Password-reset sending is awaited. Payment confirmation sending is not awaited by the webhook and returns `false` internally if SMTP is absent or sending fails. There is no persistent email queue, retry worker, delivery receipt, or resend mechanism. Mail failure does not revert an already confirmed payment.

## Customer order shipment details

`GET /api/orders/me` and `GET /api/orders/:code` return a nullable `shipment` on each entry in `deliveries`. Delivery-schedule and cancellation responses use the same projection. Checkout responses are unchanged.

- Select the active shipment for that delivery first. If none is active, select the latest by `booked_at DESC`, with `id DESC` as a deterministic tie-breaker. Return `null` only when the delivery has no shipment. This preserves tracking information for failed deliveries whose shipment is no longer active.
- The object contains `id`, `order_delivery_id`, `carrier_id`, `carrier_code`, `carrier_name`, `tracking_code`, numeric `fee`, boolean `is_simulated`, nullable boolean `is_active`, `status`, and ISO timestamp `booked_at`. Carrier code/name come from `carriers`; operational retry/error fields and raw carrier event payloads are not exposed.
- `fee` is the shipment's persisted fee, not the delivery's customer-facing `delivery_fee`. Delivery and shipment statuses remain distinct (for example, `OUT_FOR_DELIVERY` versus `IN_TRANSIT`).
- Shipment lookup is batched and limited to delivery IDs belonging to the authenticated customer's selected order(s). No extra query is made for an empty order list.
- The frontend shipment type accepts `SIMULATED` alongside `AHAMOVE` and `GRAB_EXPRESS`, and uses `boolean | null` for `is_active`. Internal simulation uses carrier code `SIMULATED`; it does not imply a live carrier integration.

No database migration or reseeding is required for this response change.

## Carrier webhook simulation

`POST /api/webhooks/carrier/simulate` belongs to `FulfillmentController`, not `WebhooksModule`. It requires a Bearer session with role `ADMIN` or `WAREHOUSE`, and `ENABLE_CARRIER_SIMULATION=true`. This is a staff simulation API; no real carrier callback endpoint is registered.

Request: `{"order_delivery_id":"<delivery-id>","event":"PICKED_UP"}`. Supported events are `PICKED_UP`, `DELIVERED`, `FAILED`, and `CANCELLED`. Success is HTTP 201 with a `message`. Missing/invalid session returns 401; wrong role or disabled simulation returns 403; invalid event returns 400; missing shipment returns 404; invalid delivery-state transition returns 409. Repeating the latest status returns a success message without adding another event.

`PICKED_UP` requires a packed delivery and moves it to `OUT_FOR_DELIVERY`; `DELIVERED`/`FAILED` require `OUT_FOR_DELIVERY`. `CANCELLED` is allowed for `PLANNED`/`PACKED` deliveries and creates a replacement simulated booking. State and events are persisted through the fulfillment repository.

## Health endpoint

`GET /api/health` is public. It executes `SELECT 1` through `DatabaseService` and returns HTTP 200 with `{"status":"ok","database":"up"}`. Query failure returns 503 with `{"message":"PostgreSQL unavailable","error":"Service Unavailable","statusCode":503}`. This is a database-connectivity check; it does not validate schema/migration state, seed data, SMTP, or SePay configuration. Initial database connection failure can prevent the whole application from starting, so an unreachable port is not an HTTP 503 response.

## Local audit — 2026-12-15 (Asia/Saigon)

Scope: preliminary route/status inventory and source review of API authorization/validation, health, mail, password reset, SePay, and carrier simulation at commit `33e3ff5`. No application or test source changes, database migrations, or real email/webhook delivery were performed.

| Check | Result |
|---|---|
| Runtime tooling | Node 22.17.1; npm 10.9.2. Used `npm.cmd` because PowerShell blocks `npm.ps1`. |
| `npm.cmd run build` | PASS |
| `npm.cmd run test:unit` | PASS, 9/9; mail transport and webhook database interactions are mocked |
| `npm.cmd run test:contract` | PASS, all 88 method/path/status contracts; 82 historical frontend call sites / 87 variants |
| Missing route inventory | No additional registered endpoint missing from the main contract; the local persistence matrix lacked SePay and has been supplemented |
| `curl.exe -sS --max-time 10 -i http://127.0.0.1:3000/api/health` | Connection refused; no running API at port 3000 |
| Local infrastructure | Docker engine pipe unavailable; Docker service stopped. No listener found on 5432/5433 or local PostgreSQL service; PostgreSQL CLI not found on PATH. Shell PG variables unset. |
| Local `.env` readiness | SMTP host/sender and SePay API key/account are empty; values of secrets were not printed. Direct Node startup does not automatically load `.env`. |
| Isolated HTTP checks | PASS, 12/12 assertions against real controllers/services in a temporary Nest app on a loopback ephemeral port, with database/repository stubs. Includes expected reproduction of the 500 below. App closed afterward. |
| Full integration / real delivery | Not run: no available local PostgreSQL fixture; SMTP/SePay unconfigured. Actual application/database health and external delivery remain unverified. |

The isolated HTTP checks covered health success/failure, reset HTML and cache header, invalid email, missing SMTP configuration, invalid reset token, array token, missing SePay configuration, missing authentication, invalid webhook payload, outgoing event acknowledgement, and unknown payment acknowledgement. These checks do not establish that the full application is healthy.

### Findings and follow-up priorities (not implemented)

1. **P2 — malformed reset token returns 500.** In `src/auth/password.service.ts:35`, `RegExp.test` coerces an array containing a 64-character string to a string, then `digest(b.token)` passes the original array to `crypto.update`. Reproduced over HTTP with `{"password":"audit-password","token":["<64 lowercase a characters>"]}`: 500, with no database call. A string-type check before regex/hash processing should reject it with 400.
2. **P2 — integration authorization checks reference a missing contract (resolved during the 2026-12-15 staff/seed fix).** The original check read the missing `docs/refactor/API_CONTRACT.md`. It now reads `docs/API_CONTRACT.md` and excludes the SePay API-key endpoint from the 47 staff Bearer authorization checks. The updated suite passed 337 HTTP checks against an isolated PostgreSQL 17 database, including staff login/password changes and seed regressions.
3. **P2 — password-reset abuse protection is incomplete in application code.** `src/auth/password.service.ts:43` runs scrypt before checking whether the token exists; syntactically valid random tokens still incur password-hashing work. No application-level request rate limiter was found. The one-minute issuance cooldown in `src/auth/password-reset.repository.ts:13` applies to forgot-password only. SMTP failure also produces 503 for an eligible active account but 201 for an unknown account, exposing an account-existence signal under that condition. Review throttling and externally visible failure/timing behavior; reverse-proxy controls were outside this audit.
4. **Reliability limitation — payment confirmation email can be lost permanently.** `src/webhooks/webhooks.service.ts:70` starts mail after payment commit without awaiting it. SMTP failure, missing configuration, or process shutdown can lose the message; duplicate payment callbacks skip mail and there is no retry/outbox. This is consistent with current best-effort behavior, not a payment rollback bug. Use a persistent outbox/retry path if email delivery must be recoverable.
5. **Reconciliation limitation — ignored incoming payments have no durable inbox.** `src/webhooks/webhooks.service.ts:82` and subsequent outcome branches return 200 for unknown codes, amount mismatches, expiry or locked delivery plans. They retain no raw event/reconciliation record, only logs. An application retry or later configuration correction cannot automatically recover those acknowledgements. Review durable event storage and an operator reconciliation process if required.

Existing safeguards observed: constant-time API-key comparison, DTO validation, exact payment/account checks, parameterized webhook SQL, planning/row locks, transaction-reference uniqueness, atomic payment/order updates, hashed reset tokens, session revocation on reset, mandatory SMTP TLS, and HTML escaping. Unit coverage supports these code paths but does not replace real database concurrency or SMTP delivery testing.

To finish the environment-dependent audit, start Docker/PostgreSQL, run the application against an initialized local database, repeat the actual health request, and run integration tests against a dedicated marked test database after addressing the test-path/auth assumptions. SMTP and provider callbacks need separately configured test credentials. No code fixes were made in this audit.

## Frontend consumers

The local frontend checkout is on main. Its locally available feature ref 95ac6a2 contains 13 API adapters. These 82 call sites list the client method expression, path and expected result. GET is the client default. The client sends JSON bodies, parses JSON responses and treats 204 as an empty response. Mock paths are separate. The health probe also calls /health relative to the configured API base.

| Adapter | Method expression | Path expression | Response type |
|---|---|---|---|
| admin-catalog-system | 'GET' | '/admin/catalog-system' | AdminCatalogSystemData |
| admin-catalog-system | 'PUT' | /admin/users/${payload.id} | AdminUserItem |
| admin-catalog-system | 'POST' | '/admin/users' | AdminUserItem |
| admin-catalog-system | 'PATCH' | /admin/users/${user_id} | void |
| admin-catalog-system | payload.id ? 'PUT' : 'POST' | payload.id ? /admin/packages/${payload.id} : '/admin/packages' | AdminPackageItem |
| admin-catalog-system | payload.id ? 'PUT' : 'POST' | payload.id ? /admin/add-ons/${payload.id} : '/admin/add-ons' | AdminAddOnItem |
| admin-catalog-system | payload.id ? 'PUT' : 'POST' | payload.id ? /admin/dishes/${payload.id} : '/admin/dishes' | AdminDishItem |
| admin-catalog-system | 'PUT' | /admin/dishes/${dish_id}/recipe | void |
| admin-catalog-system | payload.id ? 'PUT' : 'POST' | payload.id ? /admin/weekly-menus/${payload.id} : '/admin/weekly-menus' | AdminWeeklyMenuItem |
| admin-catalog-system | 'POST' | /admin/weekly-menus/${weekly_menu_id}/publish | void |
| admin-catalog-system | 'PATCH' | /admin/system-settings/${setting_id} | SystemSettingItem |
| admin-catalog-system | 'PATCH' | /admin/delivery-zones/${zone_id}/toggle | void |
| admin-cskh-refund | 'GET' | '/admin/orders' | AdminOrderRecord[] |
| admin-cskh-refund | 'POST' | /admin/orders/${encodeURIComponent(payload.order_id)}/cancel | AdminOrderRecord |
| admin-cskh-refund | 'GET' | '/admin/support-cases' | AdminSupportCaseRecord[] |
| admin-cskh-refund | 'PUT' | /admin/support-cases/${encodeURIComponent(payload.support_case_id)}/refund-account | AdminSupportCaseRecord |
| admin-cskh-refund | 'POST' | /admin/support-cases/${encodeURIComponent(payload.support_case_id)}/resolve | AdminSupportCaseRecord |
| admin-cskh-refund | 'GET' | '/admin/consultations' | ConsultationTicket[] |
| admin-cskh-refund | 'POST' | /admin/consultations/${encodeURIComponent(ticket_id)}/reply | ConsultationTicket |
| admin-cskh-refund | 'GET' | '/admin/refunds' | AdminRefundRecord[] |
| admin-cskh-refund | 'POST' | /admin/refunds/${encodeURIComponent(refund_id)}/approve | AdminRefundRecord |
| admin-cskh-refund | 'POST' | /admin/refunds/${encodeURIComponent(refund_id)}/retry | AdminRefundRecord |
| admin-cskh-refund | 'POST' | /admin/refunds/${encodeURIComponent(payload.refund_id)}/reject | AdminRefundRecord |
| admin-cskh-refund | 'POST' | /admin/refunds/${encodeURIComponent(refund_id)}/reconcile | AdminRefundRecord |
| admin-dashboard | 'GET' | /admin/dashboard?delivery_date=${encodeURIComponent(delivery_date)} | AdminDashboardResponse |
| admin-delivery-dispatch | 'GET' | /admin/delivery-dispatch?delivery_date=${encodeURIComponent(delivery_date)} | DeliveryDispatchResponse |
| admin-delivery-dispatch | 'POST' | /admin/deliveries/${order_delivery_id}/retry-book | void |
| admin-delivery-dispatch | 'POST' | '/webhooks/carrier/simulate' | { message: string } |
| admin-planning-bom | 'GET' | /admin/planning?delivery_date=${encodeURIComponent(delivery_date)} | PlanningBomResponse |
| admin-planning-bom | 'POST' | '/admin/planning/cutoff' | ManualCutoffResult |
| admin-procurement-inventory | 'GET' | '/admin/procurement-inventory' | ProcurementInventoryData |
| admin-procurement-inventory | 'POST' | /admin/purchase-orders/${po_id}/approve | PurchaseOrderDetail |
| admin-procurement-inventory | 'POST' | /admin/purchase-orders/${po_id}/send | PurchaseOrderDetail |
| admin-procurement-inventory | 'POST' | /admin/purchase-orders/${payload.purchase_order_id}/receive | PurchaseOrderDetail |
| admin-procurement-inventory | 'POST' | /admin/purchase-orders/${po_id}/shortage | PurchaseOrderDetail |
| admin-procurement-inventory | 'POST' | '/admin/inventory/issue-fefo' | void |
| admin-procurement-inventory | 'POST' | '/admin/inventory/discard' | void |
| admin-procurement-inventory | 'POST' | '/admin/purchase-orders' | PurchaseOrderDetail |
| admin-procurement-inventory | payload.id ? 'PUT' : 'POST' | payload.id ? /admin/suppliers/${payload.id} : '/admin/suppliers' | Supplier |
| admin-procurement-inventory | 'PATCH' | /admin/suppliers/${supplier_id}/toggle | { supplier: Supplier; is_paused: boolean } |
| admin-production-packing | 'GET' | /admin/production-packing?delivery_date=${encodeURIComponent(delivery_date)} | ProductionPackingData |
| admin-production-packing | 'POST' | /admin/production-batches/${payload.production_batch_id}/qc | { passed: boolean; message: string } |
| admin-production-packing | 'POST' | /admin/production-batches/${batch_id}/portioned | void |
| admin-production-packing | 'PATCH' | /admin/packings/${order_packing_id}/items/${item_id} | void |
| admin-production-packing | 'POST' | /admin/packings/${payload.order_packing_id}/complete | void |
| auth-account | 'GET' | '/auth/me' | AuthSession &#124; null |
| auth-account | 'POST' | '/auth/login' | AuthSession |
| auth-account | 'POST' | '/auth/register' | AuthSession |
| auth-account | 'POST' | '/auth/forgot-password' | ForgotPasswordResponse |
| auth-account | 'POST' | '/auth/logout' | void |
| auth-account | 'GET' | '/delivery-zones' | DeliveryZone[] |
| auth-account | 'GET' | '/account/overview' | AccountOverview |
| auth-account | 'PATCH' | '/account/profile' | User |
| auth-account | 'PUT' | '/account/customer-profile' | CustomerProfile |
| auth-account | 'POST' | '/account/addresses' | CustomerAddress |
| auth-account | 'PUT' | /account/addresses/${id} | CustomerAddress |
| auth-account | 'PATCH' | /account/addresses/${id}/default | CustomerAddress[] |
| auth-account | 'DELETE' | /account/addresses/${id} | void |
| cart-checkout | 'GET' | '/add-on-products' | AddOnProduct[] |
| cart-checkout | 'GET' | '/account/allergies' | string[] |
| cart-checkout | 'GET' | /shipping/quote?delivery_zone_id=${encodeURIComponent(delivery_zone_id)} | { delivery_fee_per_day: number; total_delivery_fee: number } |
| cart-checkout | 'POST' | '/orders' | CheckoutOrderRecord |
| cart-checkout | 'GET' | /orders/${encodeURIComponent(orderCode)}/checkout | CheckoutOrderRecord |
| cart-checkout | 'POST' | /payments/${encodeURIComponent(orderCode)}/simulate-paid | CheckoutOrderRecord |
| cart-checkout | 'POST' | /payments/${encodeURIComponent(orderCode)}/expire | CheckoutOrderRecord |
| cart-checkout | 'POST' | /orders/${encodeURIComponent(orderCode)}/payment-link | CheckoutOrderRecord |
| customer-support | 'GET' | '/support-cases/me' | SupportCaseDetail[] |
| customer-support | 'GET' | '/support-cases/eligible-deliveries' | ComplaintEligibleDelivery[] |
| customer-support | 'POST' | '/support-cases/complaints' | SupportCaseDetail |
| customer-support | 'PUT' | /support-cases/${encodeURIComponent(payload.support_case_id)}/refund-account | SupportCaseDetail |
| customer-support | 'GET' | '/consultations/me' | ConsultationTicket[] |
| customer-support | 'POST' | '/consultations' | ConsultationTicket |
| meal-catalog | 'GET' | '/catalog' | MealCatalogResponse |
| meal-catalog | 'GET' | '/packages?featured=true' | PackageDetail[] |
| my-orders | 'POST' | /orders/${encodeURIComponent(orderCode)}/cancel | CustomerOrderDetail |
| my-orders | 'GET' | '/orders/me' | CustomerOrderDetail[] |
| my-orders | 'GET' | /orders/${encodeURIComponent(orderCode)} | CustomerOrderDetail |
| my-orders | 'PATCH' | /orders/${encodeURIComponent(payload.order_code)}/delivery-schedule | CustomerOrderDetail |
| my-orders | 'POST' | '/reviews' | Review |
| tdee-survey | 'GET' | '/tdee/bootstrap' | TdeeBootstrapResponse |
| tdee-survey | 'POST' | '/tdee/calculate' | TdeeCalculationResult |
| tdee-survey | 'POST' | '/tdee/reset' | void |
