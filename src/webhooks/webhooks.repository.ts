import { ConflictException, Injectable } from '@nestjs/common'
import type { EntityManager } from 'typeorm'
import { DatabaseService } from '../database.service'
import type { ConfirmSepayPaymentInput, LockedPaymentRow, SepayConfirmOutcome } from './sepay.types'

function selectMatchingPayment(rows: LockedPaymentRow[], candidates: string[]) {
  for (const candidate of candidates) {
    const matched = rows.find((row) => String(row.payos_order_code) === candidate)
    if (matched) return matched
  }
  return rows[0]
}

function isPaymentExpired(payment: LockedPaymentRow) {
  if (typeof payment.is_expired === 'boolean') return payment.is_expired
  const expiresAt =
    payment.expires_at instanceof Date ? payment.expires_at.getTime() : Date.parse(String(payment.expires_at))
  return expiresAt <= Date.now()
}

@Injectable()
export class WebhooksRepository {
  constructor(private readonly db: DatabaseService) {}

  async confirmSepayPayment(input: ConfirmSepayPaymentInput): Promise<SepayConfirmOutcome> {
    return this.db.transaction(async (manager) => {
      // Share the same lock order as AccountRepository.withSession(..., lockPlans=true) to serialize with cutoff().
      await manager.query('SELECT pg_advisory_xact_lock_shared(312, 2)')

      const rows = await this.lockPayments(manager, input.paymentCodes)
      const payment = selectMatchingPayment(rows, input.paymentCodes)
      if (!payment) return { kind: 'payment_not_found' }

      if (payment.payment_status === 'PAID' && payment.transaction_ref === input.transactionRef)
        return { kind: 'duplicate', payment }

      if (payment.payment_status !== 'UNPAID' || payment.order_status !== 'PLACED')
        return { kind: 'payment_not_pending', payment }

      if (input.amount !== Number(payment.amount)) return { kind: 'amount_mismatch', payment }

      if (isPaymentExpired(payment)) return { kind: 'payment_expired', payment }

      const [lockedPlan] = await manager.query<{ delivery_date: string }[]>(
        `SELECT d.delivery_date
        FROM order_deliveries d
        JOIN delivery_day_plans p ON p.delivery_date=d.delivery_date
        WHERE d.order_id=$1
        ORDER BY d.delivery_date ASC
        LIMIT 1`,
        [payment.order_id],
      )
      if (lockedPlan) return { kind: 'delivery_plan_locked', payment, lockedDate: lockedPlan.delivery_date }

      const [existingRef] = await manager.query<{ id: string }[]>(
        'SELECT id FROM payments WHERE transaction_ref=$1 LIMIT 1',
        [input.transactionRef],
      )
      if (existingRef && existingRef.id !== payment.id)
        return { kind: 'duplicate_transaction_ref', payment, conflictingPaymentId: existingRef.id }

      const updatedPayments = await manager.query<{ id: string }[]>(
        `UPDATE payments
        SET status='PAID', transaction_ref=$2, paid_at=now()
        WHERE id=$1 AND status='UNPAID'
        RETURNING id`,
        [payment.id, input.transactionRef],
      )
      if (!updatedPayments.length) return { kind: 'payment_not_pending', payment }

      const updatedOrders = await manager.query<{ id: string }[]>(
        `UPDATE orders
        SET status='CONFIRMED', confirmed_at=now()
        WHERE id=$1 AND status='PLACED'
        RETURNING id`,
        [payment.order_id],
      )
      if (!updatedOrders.length)
        throw new ConflictException('Order state changed while confirming SePay payment')

      return { kind: 'confirmed', payment }
    })
  }

  private lockPayments(manager: EntityManager, paymentCodes: string[]) {
    return manager.query<LockedPaymentRow[]>(
      `SELECT p.id, p.order_id, p.payos_order_code, p.amount, p.status AS payment_status,
        p.transaction_ref, p.expires_at, (p.expires_at <= now()) AS is_expired,
        o.status AS order_status, o.order_code, o.package_name,
        u.email AS customer_email, u.full_name AS customer_name
      FROM payments p
      JOIN orders o ON o.id=p.order_id
      JOIN customer_profiles cp ON cp.id=o.customer_profile_id
      JOIN users u ON u.id=cp.user_id
      WHERE p.payos_order_code = ANY($1::bigint[])
      ORDER BY u.id ASC, o.id ASC, p.id ASC
      FOR UPDATE OF u, o, p`,
      [paymentCodes],
    )
  }
}
