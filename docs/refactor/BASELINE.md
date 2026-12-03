# Baseline at 3a4f5c1

The dedicated branch starts at origin/eatclean-be. refactor/architecture pointed to the same commit. The only untracked input was refactor-plan.md. No repository AGENTS.md was present.

## Constructor dependency graph

~~~text
Health -> Database
CatalogController -> CatalogService -> OperationsService -> Database, AccountService
AccountController, OrdersController -> AccountService, CatalogService
SupportController -> AccountService -> Database
DashboardController -> AccountService, Database, OperationsService
Care, Fulfillment, Users, AdminCatalog, Inventory -> OperationsService
PasswordController -> Database
~~~

AppModule registers 12 controllers and four singleton providers. ScheduleModule.forRoot() is registered once and no jobs are declared. The account controller consumes catalog, catalog reads operations and operations authenticates with AccountService. Separating the account store from HTTP avoids a module cycle.

## Storage and workflows

The pg pool has two-second connection and statement timeouts. Startup creates accounts, sessions, password_resets and operations if absent. Account JSONB holds profile, survey, addresses, orders, reviews and support. The singleton operations row holds catalog, inventory, plans, production, dispatch and recipes. Session lookup checks token hash, expiry and active status. Customer writes lock the account row. Scheduled changes take a shared operations lock first. Operations mutations take the operations row lock and can lock customer rows on the same client. The pool closes on shutdown. Administrative controllers and planning helpers issue SQL directly. Orders and support controllers implement transaction callbacks. Administrative roles vary per operation, including emergency procurement. Guest survey and session endpoints have separate fallback behavior.

## Deployment and verification

Dockerfile builds TypeScript and prunes dev dependencies on Node 24. Compose runs one API and PostgreSQL 17, binds HTTP to loopback, persists postgres_data, and checks database readiness and /api/health. main.ts configures CORS, 7mb JSON, port and shutdown hooks. Database, frontend origin, payment/carrier simulation, timezone and optional SMTP settings come from the environment. Host npm ci and npm run build passed. Isolated Compose project eatclean-refactor-check built the API. Original test/operations.cjs passed 102 HTTP checks before source edits. The suite creates and drops a randomly named database.

## File-level helper and constant inventory

| Source under src | Symbols |
|---|---|
| account/account.controller.ts | profileFields |
| account/account.service.ts | derive, digest |
| admin/care.controller.ts | orderView, caseView, refundView, getCase, applyBank, newRefund |
| admin/catalog-actions.ts | SLOTS, WEEKDAY_NAMES, upsertAdminPackage, upsertAdminAddOn, upsertAdminDish, saveDishRecipe, findMenuDishViolations, upsertWeeklyMenu, publishWeeklyMenu, updateSystemSetting, toggleZoneActive |
| admin/fulfillment.controller.ts | packing, batch, validDate, syncDelivery |
| admin/inventory.ts | approvePurchaseOrder, sendPurchaseOrderToSupplier, receivePurchaseOrderGoods, resolvePoShortage, issueFefoToKitchen, discardInventoryLot, createManualPurchaseOrder, createSupplier, toggleSupplierActive |
| admin/managed-catalog.ts | managedCatalog |
| admin/planning.ts | materialsFor, lockPlan |
| admin/users.controller.ts | roles, derive, hashPassword, digest, userRow |
| catalog/add-ons.ts | ADD_ON_PRODUCTS, ZONE_DELIVERY_FEES |
| catalog/schedule.ts | WEEKDAY_SHORT, toIsoDate, parseIsoDate, addDays, isWeekend, addBusinessDays, getMinSelectableDeliveryDate, isDeliveryDateDisabled, getMondayOfWeek, buildFiveDaySchedule, getRemainingTimeUntilMidnight |
| catalog/seed.ts | CATALOG_ALLERGENS, CATALOG_ZONES, CATALOG_PACKAGES, CATALOG_DISHES, WEEKDAY_LABELS, buildWeeklyMenus, buildCatalog |
| dashboard.controller.ts | stages |
| main.ts | bootstrap |
| orders/orders.controller.ts | findOrder, detail |
| support/support.controller.ts | eligible, bank |
| survey/calculator.ts | ACTIVITY_MULTIPLIERS, calculateAgeFromBirthDate, classifyBmi, calculateBmi, calculateBmrMifflinStJeor, getMacroRatios, calculateMacroBreakdown, scorePackagesForTdee, calculateDailyTdee, calculateTargetKcal, computeTdeeResult |
