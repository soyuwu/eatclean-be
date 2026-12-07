import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { timingSafeEqual } from 'node:crypto'
import type { EntityManager } from 'typeorm'
import { DatabaseService } from '../database.service'
import type { SepayWebhookEvent } from './sepay.types'

interface LockedPayment {
  id: string
  order_id: string
  amount: string | number
  payment_status: string
  transaction_ref: string | null
  expires_at: Date | string
  order_status: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseEvent(value: unknown): SepayWebhookEvent {
  if (!isRecord(value)) throw new BadRequestException('Invalid SePay webhook payload')

  const { id, accountNumber, code, content, transferType, transferAmount, referenceCode } = value
  const validId =
    (typeof id === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(id)) ||
    (typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
  const validAmount =
    (typeof transferAmount === 'number' && Number.isSafeInteger(transferAmount)) ||
    (typeof transferAmount === 'string' && /^\d+$/.test(transferAmount))
  const validCode =
    code === undefined ||
    code === null ||
    typeof code === 'string' ||
    (typeof code === 'number' && Number.isSafeInteger(code) && code > 0)

  if (
    !validId ||
    typeof accountNumber !== 'string' ||
    !accountNumber.trim() ||
    typeof transferType !== 'string' ||
    !validAmount ||
    !validCode ||
    (content !== undefined && content !== null && typeof content !== 'string') ||
    (referenceCode !== undefined &&
      referenceCode !== null &&
      (typeof referenceCode !== 'string' || referenceCode.length > 255))
  )
    throw new BadRequestException('Invalid SePay webhook payload')

  return {
    id: id as string | number,
    accountNumber: accountNumber.trim(),
    code: code as string | number | null | undefined,
    content: content as string | null | undefined,
    transferType: transferType.trim(),
    transferAmount: transferAmount as number | string,
    referenceCode: referenceCode as string | null | undefined,
  }
}

function paymentCode(event: SepayWebhookEvent): string | undefined {
  const prefix = (process.env.SEPAY_TRANSFER_PREFIX ?? 'DH').trim().toUpperCase()
  for (const candidate of [event.code, event.content]) {
    if (typeof candidate !== 'string' && typeof candidate !== 'number') continue
    const value = String(candidate).trim().toUpperCase()
    if (/^\d{1,19}$/.test(value)) return value
    if (prefix && value.startsWith(prefix)) {
      const suffix = value.slice(prefix.length)
      if (/^\d{1,19}$/.test(suffix)) return suffix
    }
  }
  return undefined
}

function ignored(reason: string) {
  return { received: true, processed: false, reason }
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name)

  constructor(private readonly database: DatabaseService) {}

  verifyAuthorization(header?: string) {
    const secret = process.env.SEPAY_WEBHOOK_API_KEY
    if (!secret) throw new ServiceUnavailableException('SePay webhook authentication is not configured')

    const match = header?.match(/^Apikey\s+(.+)$/i)
    const supplied = Buffer.from(match?.[1] ?? '')
    const expected = Buffer.from(secret)
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
      throw new UnauthorizedException()
  }

  async receiveSepay(payload: unknown) {
    const event = parseEvent(payload)
    const accountNumber = process.env.SEPAY_ACCOUNT_NUMBER?.trim()
    if (!accountNumber)
      throw new ServiceUnavailableException('SePay receiving account is not configured')

    if (event.transferType.toLowerCase() !== 'in') {
      this.logger.warn(`Ignoring non-incoming SePay event ${event.id}`)
      return ignored('not_incoming')
    }
    if (event.accountNumber !== accountNumber) {
      this.logger.warn(`Ignoring SePay event ${event.id} for an unexpected account`)
      return ignored('unexpected_account')
    }

    const code = paymentCode(event)
    if (!code) {
      this.logger.warn(`Ignoring SePay event ${event.id} without a payment code`)
      return ignored('payment_code_missing')
    }

    const amount = Number(event.transferAmount)
    if (!Number.isSafeInteger(amount) || amount <= 0)
      throw new BadRequestException('Invalid SePay transfer amount')
    const transactionRef = event.referenceCode?.trim() || String(event.id)

    return this.database.transaction(async (manager) => {
      const [payment] = await this.findPayment(manager, code)
      if (!payment) {
        this.logger.warn(`Ignoring SePay event ${event.id}: payment code was not found`)
        return ignored('payment_not_found')
      }

      if (payment.payment_status === 'PAID' && payment.transaction_ref === transactionRef)
        return { received: true, processed: false, duplicate: true }
      if (payment.payment_status !== 'UNPAID' || payment.order_status !== 'PLACED') {
        this.logger.warn(`Ignoring SePay event ${event.id}: payment is not pending`)
        return ignored('payment_not_pending')
      }
      if (amount !== Number(payment.amount)) {
        this.logger.warn(`Ignoring SePay event ${event.id}: transfer amount does not match`)
        return ignored('amount_mismatch')
      }
      if (Date.parse(String(payment.expires_at)) <= Date.now()) {
        this.logger.warn(`Ignoring SePay event ${event.id}: payment has expired`)
        return ignored('payment_expired')
      }

      const updatedPayments = await manager.query<{ id: string }[]>(
        `UPDATE payments
        SET status='PAID', transaction_ref=$2, paid_at=now()
        WHERE id=$1 AND status='UNPAID'
        RETURNING id`,
        [payment.id, transactionRef],
      )
      if (!updatedPayments.length) return ignored('payment_not_pending')

      const updatedOrders = await manager.query<{ id: string }[]>(
        `UPDATE orders
        SET status='CONFIRMED', confirmed_at=now()
        WHERE id=$1 AND status='PLACED'
        RETURNING id`,
        [payment.order_id],
      )
      if (!updatedOrders.length) throw new ConflictException('Order state changed while confirming SePay payment')

      return { received: true, processed: true }
    })
  }

  private findPayment(manager: EntityManager, code: string) {
    return manager.query<LockedPayment[]>(
      `SELECT p.id, p.order_id, p.amount, p.status AS payment_status,
        p.transaction_ref, p.expires_at, o.status AS order_status
      FROM payments p
      JOIN orders o ON o.id=p.order_id
      JOIN customer_profiles cp ON cp.id=o.customer_profile_id
      JOIN users u ON u.id=cp.user_id
      WHERE p.payos_order_code=$1
      FOR UPDATE OF u, o, p`,
      [code],
    )
  }
}
