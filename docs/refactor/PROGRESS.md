# Refactor progress

Branch `refactor/modular-architecture` starts at `origin/eatclean-be` (3a4f5c1). The supplied execution contract is the untracked lowercase `refactor-plan.md`. Its original content is preserved.

| Phase | State | Evidence and remaining work |
|---|---|---|
| 0. Baseline | Complete | See BASELINE.md and API_CONTRACT.md. Original suite passed 102 HTTP checks. Added guest, invalid, expired, logged-out and locked session cases and cross-account order visibility. Expanded suite passed 118 HTTP checks. |
| 1. Modules | Complete | Explicit feature imports and exports. DatabaseService and ScheduleModule have one owner each. npm run build passed. node test/contract.cjs matched 87 routes. Isolated operations.cjs booted Nest and passed 118 HTTP checks. |
| 2. Services | Complete | Orders, accounts, survey, support, admin catalog, inventory, dispatch, care, users, password reset and dashboard now delegate workflows to injectable services. HTTP responses and bindings stay in controllers. Build passed, 87 contract entries matched, 118 integration checks passed. |
| 3. Auth | Complete | AuthModule owns credentials, opaque-session endpoints, reset workflow, two guards, @Roles and @CurrentUser. Administrative policy comes from original per-route checks. Customer and optional access retain session validation in the data transaction and existing error ordering. Build and 87-route comparison passed. 126 HTTP checks passed, including one-use reset, session revocation and cross-customer visibility. |
| 4. Validation | Complete | Installed class-validator and class-transformer for nested runtime DTO inspection and route-local ValidationPipe. Original domain checks retain error messages for scheduling, query dates, resource IDs, order ownership, survey/profile limits, and state transitions. Extra client fields and optional supplier contact fields remain accepted. Malformed nested rows now return 400. Build passed, 87 routes matched and 134 HTTP checks passed. |
| 5. Persistence | Complete | SQL is confined to account, operations, session and password-reset repositories plus DatabaseService. Transaction helper releases every client. Cutoff reads and writes use one client. Build passed, 87 contracts matched, 143 HTTP checks passed. Integration assertions cover cross-row rollback after an actual SQL write, failed FEFO rollback, concurrent account and operations updates, and pool release. Future normalization is documented separately. |
| 6. Documentation | Pending | Quality pass, architecture and future normalization plan. |
| 7. Final regression | Pending | Clean build, Compose, complete suite, contract diff and final report. |

