# Baseline HTTP contract

Source commit 3a4f5c1. Production adds /api globally. The adjacent frontend checkout calls GET /health relative to VITE_API_BASE_URL in src/shared/api/health.ts. The backend integration suite exercises the larger client workflows. See original controller return values and feature types at the source commit for nested response shapes. Auth/me and account/overview serialize JSON null for guests. Password reset GET serves HTML with Cache-Control no-store.

| Method | Path | Success status | Request bindings | Original owner |
|---|---|---|---|---|
| DELETE | /api/account/addresses/:id | 204 | Param id string | AccountController |
| GET | /api/account/allergies | 200 |  | AccountController |
| GET | /api/account/overview | 200 |  | AccountController |
| GET | /api/add-on-products | 200 |  | CatalogController |
| GET | /api/admin/catalog-system | 200 |  | AdminCatalogController |
| GET | /api/admin/consultations | 200 |  | CareController |
| GET | /api/admin/dashboard | 200 | Query delivery_date string | DashboardController |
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
| POST | /api/admin/users | 201 | Body  UserInput | UsersController |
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

## SePay webhook

Added after the original baseline: `POST /api/webhooks/sepay` receives payment notifications from SePay, not the frontend. It requires `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>` and returns HTTP 200 with `{ "success": true, "received": true, "processed": true }` when payment is confirmed. Duplicate and ignored events also return HTTP 200 with `processed: false` and either `duplicate: true` or a `reason`. See `src/webhooks/sepay.dto.ts` and `src/webhooks/sepay.types.ts` for payload validation and response types. The route table now contains 88 endpoints; the historical frontend consumer list below is unchanged.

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
