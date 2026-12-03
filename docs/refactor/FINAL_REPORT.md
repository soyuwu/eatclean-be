# EatClean modular monolith verification

All eight phases completed on `refactor/modular-architecture`, based on `origin/eatclean-be` at `3a4f5c1`. The original application and the refactor both passed the original 102 HTTP checks. The packaged refactor also passed 144 HTTP checks in the expanded suite. An in-place upgrade on synthetic historical data preserved all four populated tables and returned equivalent results for 129 HTTP comparisons.

## Architecture comparison

| Area | At the baseline | After the refactor |
|---|---|---|
| Nest composition | AppModule registered 12 controllers and four providers directly. | AppModule composes features and the scheduler. Controllers and providers have explicit owners and imports. AccountStore supplies account access without a circular dependency on the public catalog. |
| Workflows | Order pricing, schedule checks, stock and packing changes, refunds and staff workflows lived in controllers. | Feature services own those decisions. Controllers bind routes, arguments, status codes and response headers. Catalog, survey, inventory and planning retain pure calculation helpers. |
| Authentication | AccountService, OperationsService and controllers handled credentials and route-specific permissions. | AuthModule owns opaque credentials, password reset, AuthGuard and RolesGuard. Staff routes declare roles. Customer reads and writes still check the live session, account status and ownership in the account transaction. |
| Validation | TypeScript interfaces and inline checks described the requests. | Credential endpoints use local Nest validation pipes. DTOs check nested request shapes at the point where the original workflow checked input. Domain checks still decide schedule, pricing, eligibility and state transitions. |
| Persistence | SQL appeared in services, controllers and planning helpers. | AccountRepository, SessionRepository, PasswordResetRepository and OperationsRepository own persistence. DatabaseService owns the pool and transaction lifecycle. Cutoff reads demand and writes the plan with the same client. |
| Deployment | One NestJS API and PostgreSQL 17 via Compose. | The production Dockerfile, Compose manifest, environment example, service topology and PostgreSQL schema match the baseline. |

### Module dependency graph

```mermaid
flowchart TD
  App --> Account & Survey & Catalog & Orders & Support & Admin & Dashboard & Inventory & Fulfillment & Health & Auth
  Account & Survey & Orders --> AccountStore & Catalog
  Support --> AccountStore
  Catalog --> Operations
  Admin & Dashboard & Fulfillment --> Auth & Operations & AccountStore
  Inventory --> Auth & Operations
  Auth --> Database & AccountStore
  AccountStore & Health & Operations --> Database
```

## Checkpoints and files

| Phase | Local checkpoint | Main changes |
|---|---|---|
| 0 | `ebde17b` | Captured baseline dependencies, route contracts, original plan and characterization tests. |
| 1 | `6246a1d` | Introduced feature modules, AccountStoreModule and the shared database boundary. |
| 2 | `bedf4ac` | Extracted controller workflows into services across accounts, orders, support and staff features. |
| 3 | `6a42437` | Added `src/auth/` with credentials, session endpoints, reset workflow, guards and decorators. |
| 4 | `2954636` | Introduced scoped and nested DTO validation. Added class-validator and class-transformer to the manifest and lockfile. |
| 5 | `16dd063` | Consolidated SQL in repositories, shared transaction handling and documented future normalization. |
| 6 | `6ce8ca1` | Organized dashboard, inventory, fulfillment and health directories. Updated README, architecture documentation, frontend contract inventory and test scripts. |
| 7 | Commit containing this report | Expanded `test/contract.cjs`, `test/unit.cjs` and `test/operations.cjs`. Added `test/prepare-baseline.cjs` and `test/upgrade.cjs` for reproducible historical comparison. |

## Verification results

All database runs used the isolated Compose project `eatclean-refactor-check`. The integration and upgrade suites create independently named test databases and remove them after use. No production records were needed.

| Command or check | Observed result |
|---|---|
| `npm ci`, `npm run build` | Clean installation and TypeScript compilation succeeded. The Docker build also installed dependencies from the lockfile, compiled and pruned development dependencies. |
| TypeScript with `--noEmit --noUnusedLocals --noUnusedParameters` | Passed. |
| `docker compose -p eatclean-refactor-check up -d --build --wait` | The production entry point started. Both the API and database passed their health checks. A host request to `GET /api/health` returned HTTP 200 and `{"status":"ok","database":"up"}`. |
| `node --test test/unit.cjs` | 4 passed. Covered schedule boundaries, shipping quotes, optional sessions, and reset-email token generation and failure cleanup using an in-memory mail transport. |
| Original `test/operations.cjs` from `3a4f5c1`, executed in the final image | 102 HTTP checks passed, matching the pre-change run. No original assertion was removed from the expanded file. |
| `node test/operations.cjs` in the final image with the test directory mounted | 144 HTTP checks passed across customer, admin, warehouse, kitchen, packing and care workflows. Additional assertions verified failed FEFO rollback, rollback across tables, concurrent account and operations writes, pool release and denial of late orders after cutoff. |
| `node test/contract.cjs` | All 87 baseline method/path/success-status entries matched. All 82 frontend call sites from 13 adapters at local frontend ref `95ac6a2` mapped to routes, including 87 method/path variants. Module traversal found unique controller/provider ownership and no circular import. |
| `node test/prepare-baseline.cjs`, then `node test/upgrade.cjs` in the final image | Booted the original Nest module, populated its database, closed it and booted the refactor against the same database. All 87 routes matched for body, path and query bindings and declared response headers. All 129 selected HTTP results matched for status, content type, cache header and body, including guest and customer denial on all 47 staff routes. |
| Database snapshot and runtime checks inside `test/upgrade.cjs` | Startup preserved table rows, column definitions, defaults, constraints and indexes. A historical session could write a consultation after upgrade while retaining its existing order and an unfamiliar JSONB field. Nest registered one DatabaseService provider and the scheduler registry contained no jobs in any category. |

To repeat the historical comparison from the repository root, run the following after the clean build. The historical JavaScript is generated under ignored `dist/` from local Git objects. The candidate code runs from the built image.

```powershell
node test/prepare-baseline.cjs
docker compose -p eatclean-refactor-check up -d --build --wait
docker compose -p eatclean-refactor-check run --rm --no-deps -T -v ./dist/refactor-baseline:/app/dist/refactor-baseline:ro -v ./test:/app/test:ro api node test/upgrade.cjs
```

## Compatibility, limitations and follow-up

The original build and integration suite passed at baseline. Docker Desktop and the host Node launcher initially needed environment setup. The final checks used the packaged API and PostgreSQL successfully. The reviewed diff contains backend source, tests, documentation and dependency metadata. Git excludes the local environment file. The branch adds no migration or database dump.

Malformed nested inputs such as a null receipt line now receive a controlled HTTP 400. The contract and upgrade checks cover declared routes, selected payloads and actual client method/path expressions. Browser rendering, production load and delivery to a live SMTP server were outside these checks. Payment and carrier workflows used the existing simulation modes.

The singleton operations row still serializes concurrent writers. Any future effort to normalize the JSONB documents should begin with representative load measurements and a restoration rehearsal. The separate [normalization proposal](FUTURE_DATABASE_NORMALIZATION.md) covers backfill, constraints, concurrency and rollback. For ongoing feature work, use the [architecture guide](../ARCHITECTURE.md) and keep the contract and integration suites in the review checks.
