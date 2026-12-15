import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { MailService } from '../mail/mail.service'
import { validateRequest } from '../validation/request-validation'
import { SepayWebhookDto } from './sepay.dto'
import {
  buildTransactionRef,
  extractPaymentCodes,
  normalizeSepayEvent,
  verifySepayAuthorization,
} from './sepay'
import type { SepayIgnoredReason, SepayWebhookEvent, SepayWebhookResponse } from './sepay.types'
import { WebhooksRepository } from './webhooks.repository'

function ignored(reason: SepayIgnoredReason): SepayWebhookResponse {
  return { success: true, received: true, processed: false, reason }
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name)

  constructor(
    private readonly repository: WebhooksRepository,
    private readonly mail: MailService,
  ) {}

  verifyAuthorization(header?: string) {
    verifySepayAuthorization(header)
  }

  async receiveSepay(authorization: string | undefined, payload: unknown): Promise<SepayWebhookResponse> {
    this.verifyAuthorization(authorization)
    validateRequest(SepayWebhookDto, payload, 'Invalid SePay webhook payload')

    const accountNumber = process.env.SEPAY_ACCOUNT_NUMBER?.trim()
    if (!accountNumber)
      throw new ServiceUnavailableException('SePay receiving account is not configured')

    const event = normalizeSepayEvent(payload as SepayWebhookEvent)
    if (event.transferType !== 'in') {
      this.logger.warn(`Ignoring non-incoming SePay event ${event.id}`)
      return ignored('not_incoming')
    }
    if (event.accountNumber !== accountNumber) {
      this.logger.warn(`Ignoring SePay event ${event.id} for an unexpected account`)
      return ignored('unexpected_account')
    }

    const paymentCodes = extractPaymentCodes(event)
    if (!paymentCodes.length) {
      this.logger.warn(
        `Ignoring SePay event ${event.id} without a valid payment code (amount=${event.transferAmount})`,
      )
      return ignored('payment_code_missing')
    }

    if (!Number.isSafeInteger(event.transferAmount) || event.transferAmount <= 0)
      throw new BadRequestException('Invalid SePay transfer amount')

    const transactionRef = buildTransactionRef(event)
    const outcome = await this.repository.confirmSepayPayment({
      paymentCodes,
      amount: event.transferAmount,
      transactionRef,
    })

    switch (outcome.kind) {
      case 'confirmed':
        if (outcome.payment.customer_email && outcome.payment.order_code) {
          void this.mail.sendPaymentConfirmed({
            to: outcome.payment.customer_email,
            customerName: outcome.payment.customer_name,
            orderCode: outcome.payment.order_code,
            packageName: outcome.payment.package_name ?? 'Gói EatClean',
            amount: event.transferAmount,
            transactionRef,
          })
        }
        return { success: true, received: true, processed: true }
      case 'duplicate':
        return { success: true, received: true, processed: false, duplicate: true }
      case 'payment_not_found':
        this.logger.warn(
          `Ignoring SePay event ${event.id}: payment code was not found (codes=${paymentCodes.join(',')}, amount=${event.transferAmount}, ref=${transactionRef})`,
        )
        return ignored('payment_not_found')
      case 'payment_not_pending':
        this.logger.warn(
          `Ignoring SePay event ${event.id}: payment ${outcome.payment.id} / order ${outcome.payment.order_id} is not pending (payment=${outcome.payment.payment_status}, order=${outcome.payment.order_status}, ref=${transactionRef})`,
        )
        return ignored('payment_not_pending')
      case 'amount_mismatch':
        this.logger.warn(
          `Ignoring SePay event ${event.id}: amount mismatch for payment ${outcome.payment.id} / order ${outcome.payment.order_id} (received=${event.transferAmount}, expected=${outcome.payment.amount}, ref=${transactionRef})`,
        )
        return ignored('amount_mismatch')
      case 'payment_expired':
        this.logger.warn(
          `Ignoring SePay event ${event.id}: payment ${outcome.payment.id} / order ${outcome.payment.order_id} has expired (amount=${event.transferAmount}, ref=${transactionRef})`,
        )
        return ignored('payment_expired')
      case 'delivery_plan_locked':
        this.logger.error(
          `Ignoring SePay event ${event.id}: delivery date ${outcome.lockedDate} is already locked for payment ${outcome.payment.id} / order ${outcome.payment.order_id} (amount=${event.transferAmount}, ref=${transactionRef})`,
        )
        return ignored('delivery_plan_locked')
      case 'duplicate_transaction_ref':
        this.logger.error(
          `Ignoring SePay event ${event.id}: transaction_ref ${transactionRef} already belongs to payment ${outcome.conflictingPaymentId}, refusing payment ${outcome.payment.id}`,
        )
        return ignored('duplicate_transaction_ref')
    }
  }
}
