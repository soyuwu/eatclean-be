# EatClean backend

One NestJS process serves the public and staff APIs, initializes storage and registers the scheduler once. There are currently no scheduled jobs. PostgreSQL 17 is the single source of persisted data. The deployment entry point is `dist/main.js`.

## Module imports and ownership

~~~mermaid
flowchart TD
  App --> Account & Catalog & Orders & Survey & Support & Admin & Inventory & Fulfillment & Dashboard & Health & Auth
  Account --> AccountStore & Catalog
  Orders --> AccountStore & Catalog
  Survey --> AccountStore & Catalog
  Support --> AccountStore
  Catalog --> Operations
  Inventory --> Auth & Operations
  Fulfillment --> Auth & Operations & AccountStore
  Admin --> Auth & Operations & AccountStore
  Dashboard --> Auth & Operations & AccountStore
  Auth --> AccountStore & Database
  Operations --> Database
  AccountStore --> Database
  Health --> Database
~~~

| Module | Providers and exports |
|---|---|
| Database | Exports DatabaseService, owner of the process-wide pg pool and transaction helper. |
| AccountStore | Exports AccountRepository and AccountService. AccountRepository implements JSONB queries and locks. AccountService checks session identity, account status and locked delivery days before invoking feature callbacks. |
| Auth | Owns AuthController, PasswordController, credential verification, password reset and role policy. Exports AuthService, SessionRepository, AuthGuard and RolesGuard. PasswordResetRepository stays private. |
| Operations | Exports OperationsRepository. It owns the singleton operations document and serializes writes. |
| Catalog | Exports CatalogService. Builds the public catalog from the managed catalog or defaults in seed.ts. |
| Account, Survey, Orders, Support | Each owns its HTTP controller and workflow service. Other modules import AccountStore for transactional account access. |
| Admin | Owns managed catalog, staff users and care workflows, including refunds. |
| Dashboard, Inventory, Fulfillment | Own planning/cutoff, procurement/stock and production/packing/dispatch respectively. Each has a private service. |
| Health | Uses DatabaseService to test PostgreSQL connectivity. |

## Request and authentication lifecycle

`main.ts` configures the /api prefix, JSON body limit, frontend CORS origin, shutdown hooks and listening port. Controllers bind HTTP inputs and delegate. Feature services apply business rules. Request DTOs cover credential fields and nested structures. Validation runs after ownership or state checks on routes where clients depend on that error ordering. There is no global coercion or stripping of extra client fields.

For `GET /api/catalog`, CatalogController calls CatalogService. The service reads OperationsRepository, filters managed data for public consumption and projects the response. When an administrator has not saved a catalog, it uses the seed catalog.

For `POST /api/orders`, OrdersService reads the catalog and delivery quote, then requests write access through AccountService. The account repository locks the plan and account, verifies the unexpired session and hands the current JSON document to the service. OrdersService validates the five-day schedule and meal slots, calculates prices, constructs payment and delivery records and updates the account state. PostgreSQL commits the result before the controller response completes.

Registration and login return random opaque tokens. Passwords use scrypt with a random salt. PostgreSQL stores session token digests and expiry times. A customer transaction checks the digest, expiry, active account and ownership against the database. Optional reads such as auth/me preserve their guest fallback. Administrative @Roles metadata runs AuthGuard, then RolesGuard. @CurrentUser supplies the principal where a workflow needs the actor ID or conditional role policy. Password reset consumes a one-use digest and revokes account sessions in the same SQL statement.

## Pool and transaction boundaries

DatabaseService creates one pool, tests connectivity with SELECT 1 and ends the pool during shutdown. AccountRepository and OperationsRepository initialize the existing schema idempotently. DatabaseService.transaction checks out one client, begins a transaction, commits successful work, rolls back failure and releases in finally.

- Account writes lock the owning row with FOR UPDATE. Changes affected by cutoff first take FOR SHARE on the operations row. Reads still validate the live session.
- Operations writes lock row 1 FOR UPDATE before reading/modifying JSONB. Staff workflows that also touch accounts pass the existing client to AccountRepository. Cutoff reads demand on that same client and locks affected account rows in ID order.
- Both documents are read-modify-written under lock. Every writer to the singleton operations record competes for the same lock. Some admin views scan JSON arrays. The separate normalization proposal explains how to evaluate a future migration.

## Adding a feature

Put the controller, service, DTOs and domain helpers in a feature directory. Register providers once in its module and export only services other features need. Import the owning module for each external provider. Add the feature module to AppModule. Use a pure function for standalone calculations. For a new protected staff route, declare the roles and take the current principal when the workflow needs it. For customer data, perform ownership checks inside account access. Add HTTP characterization for the contract and regression coverage for transaction effects. Run the README build, contract, unit and isolated integration checks.
