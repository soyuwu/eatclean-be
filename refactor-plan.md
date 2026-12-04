# EATCLEAN BACKEND — REFACTOR EXECUTION PLAN

## 1. Objective

Refactor the existing EatClean NestJS backend into a maintainable modular monolith with explicit module boundaries, proper dependency injection, separation of concerns, centralized authentication and authorization, runtime request validation, and a clear data access layer.

The refactor must preserve existing business behavior, frontend compatibility, database contents, and deployment architecture.

Inspect the current repository before implementation. Treat the actual source code as the source of truth if it differs from this plan.

## 2. Global constraints

- Do not modify or merge directly into `main` or `eatclean-be`.
- Preserve existing uncommitted user changes.
- Do not modify the frontend repository.
- Preserve existing API paths, HTTP methods, request fields, response structures, status codes, and business rules.
- Preserve PostgreSQL and the existing `pg` driver.
- Do not introduce TypeORM, Prisma, Redis, Kubernetes, or microservices.
- Preserve the existing database schema and persisted data.
- Do not replace opaque session tokens with JWT.
- Preserve Docker Compose and EC2 deployment compatibility.
- Do not delete existing tests or weaken assertions to obtain passing results.
- Do not access or mutate production databases.
- Do not expose credentials or commit `.env`.
- Do not push, merge, or deploy without explicit authorization.
- Avoid unrelated improvements and speculative abstractions.
- Add dependencies only when necessary and document the reason.

## 3. Execution protocol

Create and maintain `docs/refactor/PROGRESS.md`.

For each phase:

1. Inspect the relevant source files.
2. Identify affected dependencies and API contracts.
3. Implement the smallest coherent set of changes.
4. Run build and relevant tests.
5. Investigate and resolve regressions.
6. Record changes, decisions, verification commands, results, and remaining issues.
7. Create a local checkpoint commit after successful verification.
8. Continue to the next phase.

Do not mark a phase complete without evidence.

If a test fails before any modifications, document it as a baseline failure.

If a blocker cannot be resolved without changing the agreed constraints, record it and request a decision. Continue independent tasks when safe.

---

## Phase 0 — Baseline and architecture audit

### Tasks

- Inspect Git status, branch, commit history, and existing project instructions.
- Create the refactor branch from the intended source branch.
- Inventory every controller, route, provider, helper, and scheduled job.
- Map constructor dependencies between providers and controllers.
- Identify circular dependency risks.
- Identify controllers containing business or persistence logic.
- Inspect existing authentication and authorization behavior.
- Document existing database tables and JSONB persistence.
- Inspect Dockerfile, Compose configuration, environment variables, and test scripts.
- Record API contracts consumed by the frontend where available.
- Run `npm ci` and `npm run build`.
- Run existing integration tests against an isolated test database.
- Add characterization tests for important behaviors that are currently untested.

### Deliverables

- `docs/refactor/BASELINE.md`
- `docs/refactor/API_CONTRACT.md`
- Initial dependency graph
- Baseline build and test results

### Acceptance criteria

- Current architecture and dependencies are documented.
- Existing API endpoints are inventoried.
- Baseline failures and limitations are recorded.
- No production data or existing application behavior is modified.

---

## Phase 1 — NestJS module encapsulation

### Tasks

Replace the single AppModule registration model with feature modules.

Create appropriate modules based on actual ownership:

- DatabaseModule
- AccountModule
- CatalogModule
- OrdersModule
- OperationsModule
- AdminModule
- InventoryModule
- FulfillmentModule
- SupportModule
- SurveyModule where appropriate
- DashboardModule
- HealthModule

Introduce AuthModule during Phase 3, unless it can be safely extracted earlier.

Register each controller and provider in its owning module.

Use NestJS module imports and exports to resolve cross-module dependencies.

Initial dependency direction:

- AccountModule imports DatabaseModule.
- OperationsModule imports DatabaseModule and AccountModule as required by existing dependencies.
- CatalogModule imports OperationsModule.
- OrdersModule imports AccountModule and CatalogModule.
- Other modules import only dependencies they actually consume.

DatabaseModule must own DatabaseService and export the existing connection pool provider through DatabaseService.

OperationsModule is a transitional boundary for existing shared JSONB operations persistence.

Avoid making public CatalogModule depend on AdminModule merely to access OperationsService.

Keep AppModule focused on application composition and global infrastructure configuration.

Register ScheduleModule.forRoot() once.

Do not duplicate provider registrations across modules.

Avoid global modules and forwardRef() unless a concrete requirement justifies them.

Preserve existing provider scope and initialization behavior.

### Acceptance criteria

- AppModule no longer registers feature controllers and feature services directly.
- Each feature controller has one owning module.
- Each shared provider has one primary registration.
- All required imports and exports are explicit.
- No unresolved dependencies.
- No unintended circular dependencies.
- No duplicate scheduled jobs or database connection pools.
- Application starts successfully.
- Existing API routes and integration tests remain compatible.

---

## Phase 2 — Separation of concerns

### Tasks

Extract business logic from controllers into feature services.

Prioritize:

- OrdersController
- SupportController
- AdminCatalogController
- FulfillmentController
- InventoryController
- CareController
- DashboardController
- AccountController where necessary

Create dedicated services such as:

- OrdersService
- SupportService
- InventoryService
- FulfillmentService
- AdminCatalogService
- DashboardService

Controllers should primarily handle:

- HTTP routing
- Request parameter extraction
- Guard and validation configuration
- Delegating to service methods
- HTTP-specific response behavior

Services should handle:

- Business rules
- Order creation and pricing
- Delivery scheduling
- Payment state transitions
- Inventory and procurement logic
- Support workflows
- Cross-feature orchestration

Preserve existing pure helper functions for calculations and transformations.

Do not create unnecessary injectable classes for simple stateless utilities.

Gradually reduce the responsibilities exposed through AccountService and OperationsService without changing persistence behavior.

### Acceptance criteria

- Major controllers no longer contain substantial business workflows.
- Controllers do not execute raw SQL.
- Business logic is independently testable.
- Pricing, delivery dates, payment simulation, inventory updates, and support behavior remain unchanged.
- Build and regression tests pass, or any pre-existing failures remain explicitly documented.

---

## Phase 3 — Authentication and authorization

### Tasks

Audit current opaque session-token authentication.

Extract authentication concerns into AuthModule and appropriate providers without changing the token format or storage behavior.

Introduce:

- AuthService or SessionService
- AuthGuard
- RolesGuard
- CurrentUser decorator
- Roles decorator

Preserve existing public endpoints and optional-authentication behavior.

Replace repetitive authorization header handling with centralized authentication where appropriate.

Preserve all existing role and account-status checks.

Maintain authorization and ownership checks within the same transactional boundary when required for correctness.

Do not remove transactional authorization checks merely because a Guard has authenticated the request.

Preserve:

- scrypt password hashing
- Random salts
- Hashed session tokens
- Session expiry
- Account status restrictions
- Password reset workflow
- Logout and token invalidation

### Acceptance criteria

- Missing and invalid tokens are rejected consistently.
- Expired tokens are rejected.
- Existing public routes remain public.
- Administrative routes enforce the existing roles.
- Customers cannot access another customer's private resources.
- Existing authentication response contracts are preserved.
- No privilege escalation or authorization bypass is introduced.
- Authentication regression tests pass.

---

## Phase 4 — DTO and runtime validation

### Tasks

Audit incoming request bodies, route parameters, and query parameters.

Introduce DTO classes with `class-validator` and `class-transformer` where necessary.

Prioritize:

- Account registration and login
- Order creation
- Delivery schedule changes
- Catalog administration
- Inventory operations
- Support requests
- Survey inputs

Convert request interfaces to runtime-validatable DTO classes where appropriate.

Keep response interfaces and internal domain types separate from request DTOs.

Use nested validation for arrays and complex request bodies.

Introduce ValidationPipe progressively.

Do not enable strict global validation until all affected routes have been audited for compatibility.

Preserve existing snake_case API fields, optional fields, accepted values, and error contracts.

Do not change business validation rules without explicit approval.

### Acceptance criteria

- Malformed requests are rejected predictably.
- Valid existing frontend payloads remain accepted.
- Invalid nested inputs are covered by tests.
- No unexpected response-field or error-contract changes.
- No valid API consumer is broken by global validation.

---

## Phase 5 — Data access and transaction boundaries

### Tasks

Separate raw SQL and persistence logic from feature business logic.

Introduce repository or storage providers where they improve clarity.

Potential components:

- AccountRepository
- SessionRepository
- OperationsRepository
- PasswordResetRepository

Use the existing DatabaseService and PostgreSQL connection pool.

Do not create a new connection pool per repository.

Preserve parameterized SQL.

Maintain existing transaction semantics:

- BEGIN
- COMMIT
- ROLLBACK
- FOR UPDATE
- FOR SHARE
- Connection release

When extracting persistence logic, ensure queries belonging to the same transaction use the same PoolClient.

Maintain consistent lock acquisition order.

Preserve current JSONB persistence and schema.

Do not split existing JSONB data into relational tables during this refactor.

Document existing database limitations and propose a separate migration plan for future normalization.

### Acceptance criteria

- Controllers contain no raw SQL.
- Persistence responsibilities have clear ownership.
- Transactions remain atomic.
- Rollback and connection release behavior are preserved.
- Concurrent writes do not introduce lost updates.
- Existing database contents remain compatible.
- No destructive schema changes are introduced.

---

## Phase 6 — Code quality and documentation

### Tasks

- Standardize naming conventions and import organization.
- Remove unused imports and confirmed dead code.
- Improve TypeScript types where necessary.
- Avoid unnecessary `any` and unsafe casts.
- Consolidate duplicated logic when behavior is equivalent.
- Organize DTOs, domain types, and helpers within owning modules.
- Keep feature-specific code outside common utilities.
- Review configuration and environment-variable handling.
- Preserve existing startup and shutdown behavior.
- Add useful development and test scripts where appropriate.
- Update README with development, build, testing, and deployment instructions.

Create `docs/ARCHITECTURE.md` containing:

- Project architecture overview
- Module dependency graph
- Provider ownership and exports
- Request lifecycle
- Authentication lifecycle
- Database connection lifecycle
- Transaction boundaries
- Instructions for adding a new feature module

Use the Catalog and Orders features as practical architecture examples.

### Acceptance criteria

- New developers can identify where each feature belongs.
- Architecture documentation matches the implemented code.
- Build succeeds.
- Existing deployment instructions remain valid.
- No unnecessary framework abstractions are introduced.

---

## Phase 7 — Final regression and verification

### Tasks

Run final verification in a local or isolated test environment.

- Clean dependency installation.
- TypeScript build.
- Application bootstrap.
- Docker Compose build and startup.
- Health endpoint verification.
- Existing integration test suite.
- New unit and characterization tests.
- Authentication and authorization tests.
- Catalog and order workflow tests.
- Inventory and fulfillment workflow tests.
- Concurrent database update tests.
- Transaction rollback tests.
- API contract comparison against baseline.

Review the final Git diff.

Confirm no credentials, production data, unrelated modifications, or destructive migrations are included.

Create `docs/refactor/FINAL_REPORT.md` containing:

- Architecture before and after
- Module dependency graph
- Completed phases
- Files and modules changed
- Verification commands and actual results
- Baseline failures, if any
- New unresolved issues, if any
- API compatibility assessment
- Database compatibility assessment
- Deferred improvements
- Recommended next steps

## Definition of Done

The goal is complete only when:

- The backend uses explicit feature modules.
- Module imports, exports, providers, and controllers are correctly registered.
- Dependency injection resolves without startup errors.
- Controllers are thin and business logic has appropriate service ownership.
- Authentication and authorization are centralized without behavior regressions.
- Runtime validation covers relevant request inputs.
- Database access and transaction responsibilities are clearly separated.
- Existing database schema and data remain compatible.
- Existing API contracts are preserved.
- Docker deployment remains compatible.
- Build and required regression checks have been executed successfully.
- Any pre-existing failures are explicitly documented and distinguished from new failures.
- All architectural decisions and verification results are documented.
- Work remains on the dedicated refactor branch.

Never claim successful verification for commands that were not executed.

## Non-goals and deferred work

The following are explicitly outside this refactor:

- Database normalization of accounts.state and operations.data
- ORM migration
- Payment provider replacement
- Microservices
- Redis caching
- Kubernetes
- AWS infrastructure redesign
- New business features

Produce a separate future plan for database normalization, including migration strategy, foreign keys, indexes, data integrity, concurrency, and rollback requirements, but do not implement that migration.

## Implementation notes

Phase 1 splits AccountStoreModule from AccountModule. The account HTTP controller consumes CatalogService, while CatalogService reads operations and OperationsService consumes account sessions. Importing only AccountStoreModule in OperationsModule keeps the graph acyclic. SurveyModule owns the TDEE routes.

Phase 5 keeps AccountStoreModule as the shared account transaction boundary. OperationsService, which now only performs storage, becomes OperationsRepository. Dashboard cutoff formerly read demand through the pool during a transaction. The refactor routes that read through the existing PoolClient to avoid splitting a transaction across connections.
