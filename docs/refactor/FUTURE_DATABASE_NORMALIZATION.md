# Future PostgreSQL normalization

This proposal needs a separate migration project, backups and operational approval. The modular refactor keeps the four existing tables.

1. Profile real volumes, JSON variations and lock wait times using an approved sanitized copy. Inventory historical accounts missing optional arrays, delivery IDs repeated in planning and dispatch, and payment/refund rounding. Define conflict resolution before backfill.
2. Add tables alongside JSONB for orders, lines, delivery days, payments, support cases, refunds, recipes, ingredient lots, movements, procurement and dispatch. Retain public IDs as their existing text or UUID types. Add parent-child foreign keys, unique order/delivery codes and unique keys for idempotent operations. Index ownership, delivery date, payment/refund status and FEFO lookups after checking representative query plans.
3. Build a resumable, idempotent backfill with bounded batches and a durable high-water mark. Validate row counts, ownership, monetary totals, refund ceilings, stock movement balances and delivery states against JSONB. Reconcile optional or ambiguous legacy data before enforcing constraints.
4. During the transition write both representations inside the same PostgreSQL transaction. Establish a single ordering for plan, account, order and lot locks. Test simultaneous cutoff/order creation, receipt/issue, and duplicate payment/refund events under load.
5. Shadow-read both models and compare canonical API responses. Switch reads by feature after parity and a restore rehearsal. Keep a time-limited rollback window with the old JSONB maintained. Roll back by returning reads to JSONB and reconciling intervening writes. Retire old storage only in a later approved release.
