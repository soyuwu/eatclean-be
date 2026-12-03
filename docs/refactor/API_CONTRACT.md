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
