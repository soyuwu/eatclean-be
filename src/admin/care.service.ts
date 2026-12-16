import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { AccountView } from '../account/account-view'
import { AccountRepository } from '../account/account.repository'
import type { Principal } from '../auth/authorization'
import { addDays, parseIsoDate, toIsoDate } from '../catalog/schedule'
import { DatabaseService } from '../database.service'
import type { CheckoutOrderRecord } from '../orders/types'
import type { Refund, SupportCaseDetail } from '../support/types'

function orderView(r: CheckoutOrderRecord) {
  const first = r.order_deliveries[0]
  const deadline = first ? addDays(parseIsoDate(first.delivery_date), -3) : new Date(0)
  deadline.setHours(23, 59, 59, 999)
  const canCancel =
    r.order.status === 'CONFIRMED' &&
    r.order_deliveries.every((d) => d.status === 'SCHEDULED') &&
    deadline >= new Date()
  return {
    order: r.order,
    package_name: r.package_name,
    package_code: r.package_code,
    payment_id: r.payment.id,
    payment_amount: r.payment.amount,
    payment_status: r.payment.status,
    deliveries: r.order_deliveries,
    is_schedule_locked: toIsoDate(new Date(r.order.placed_at)) !== toIsoDate(new Date()),
    can_cancel_order: canCancel,
    cancel_block_reason: canCancel ? null : 'Đơn ngoài điều kiện hủy.',
  }
}

function caseView(c: SupportCaseDetail, r: CheckoutOrderRecord) {
  return {
    ...c,
    customer_name: r.order.ship_to_name,
    customer_phone: r.order.ship_to_phone,
    payment_id: r.payment.id,
    payment_amount: r.payment.amount,
    delivery_fee: r.order_deliveries.find((d) => d.id === c.order_delivery_id)?.delivery_fee ?? 0,
    sla_hours_elapsed: Math.max(
      0,
      Math.floor(
        (Date.parse(c.resolved_at ?? new Date().toISOString()) - Date.parse(c.created_at)) / 3600000,
      ),
    ),
    has_active_refund: c.refunds.some((f) => ['PENDING', 'PROCESSING', 'SUCCEEDED'].includes(f.status)),
  }
}

function refundView(f: Refund, c: SupportCaseDetail, r: CheckoutOrderRecord, a: AccountView) {
  return {
    ...f,
    case_code: c.case_code,
    case_type: c.case_type,
    order_code: c.order_code,
    customer_name: r.order.ship_to_name,
    payment_amount: r.payment.amount,
    is_simulated: true,
    already_refunded_amount: (a.cases ?? [])
      .flatMap((c) => c.refunds)
      .filter(
        (v) =>
          v.id !== f.id && v.payment_id === f.payment_id && ['PROCESSING', 'SUCCEEDED'].includes(v.status),
      )
      .reduce((n, v) => n + v.amount, 0),
  }
}

function getCase(a: AccountView, id: string) {
  const c = a.cases?.find((c) => c.id === id)
  const r = a.orders?.find((r) => r.order.id === c?.order_id)
  if (!c || !r) throw new NotFoundException()
  return { c, r }
}

export type Bank = { refund_bank_bin?: string; refund_account_no?: string; refund_account_name?: string }

function applyBank(c: SupportCaseDetail, b: Bank) {
  if (!b.refund_bank_bin && !b.refund_account_no && !b.refund_account_name) return
  if (
    ![b.refund_bank_bin, b.refund_account_no, b.refund_account_name].every(
      (v) => typeof v === 'string' && v.trim(),
    )
  )
    throw new BadRequestException('Incomplete bank details')
  c.refund_bank_bin = b.refund_bank_bin!.trim()
  c.refund_account_no = b.refund_account_no!.trim()
  c.refund_account_name = b.refund_account_name!.trim()
  for (const f of c.refunds.filter((f) => ['PENDING', 'FAILED'].includes(f.status))) {
    f.bank_bin = c.refund_bank_bin
    f.account_no = c.refund_account_no
    f.account_name = c.refund_account_name
  }
}

function newRefund(c: SupportCaseDetail, r: CheckoutOrderRecord) {
  if (
    c.estimated_refund_amount <= 0 ||
    r.payment.status !== 'PAID' ||
    c.estimated_refund_amount > r.payment.amount
  )
    throw new ConflictException('Invalid refund amount')
  c.refunds.push({
    id: randomUUID(),
    support_case_id: c.id,
    payment_id: r.payment.id,
    refund_code: 'RF-' + randomUUID(),
    amount: c.estimated_refund_amount,
    bank_bin: c.refund_bank_bin ?? '',
    account_no: c.refund_account_no ?? '',
    account_name: c.refund_account_name ?? '',
    payos_payout_id: null,
    status: 'PENDING',
    failure_reason: null,
    approved_by_user_id: null,
    created_at: new Date().toISOString(),
    approved_at: null,
    refunded_at: null,
  })
}

@Injectable()
export class CareService {
  constructor(
    private readonly db: DatabaseService,
    private readonly accountRepository: AccountRepository,
  ) {}

  private async accounts() {
    return this.accountRepository.careAccounts()
  }

  private async change<T>(
    principal: Principal,
    filter: import('../account/account.repository').OwnerLookup,
    action: (a: AccountView, actor: string) => T,
  ) {
    const actor = principal.id
    return this.db.transaction(async (client) => {
      const a = await this.accountRepository.lockMatching(client, filter)
      if (!a) throw new NotFoundException()
      const original=structuredClone(a)
      const result = action(a, actor)
      await this.accountRepository.save(client, original, a)
      return result
    })
  }

  async orders() {
    return (await this.accounts()).flatMap((a) => (a.orders ?? []).map(orderView))
  }

  async consultations() {
    return (await this.accounts()).flatMap((a) => a.consultations ?? [])
  }

  async cases() {
    return (await this.accounts()).flatMap((a) => (a.cases ?? []).map((c) => caseView(c, getCase(a, c.id).r)))
  }

  async refunds() {
    return (await this.accounts()).flatMap((a) =>
      (a.cases ?? []).flatMap((c) => c.refunds.map((f) => refundView(f, c, getCase(a, c.id).r, a))),
    )
  }

  reply(principal: Principal, id: string, reply: string) {
    return this.change(principal, {kind:'consultation',id}, (a) => {
      if (typeof reply !== 'string' || !reply.trim()) throw new BadRequestException()
      const t = a.consultations!.find((t) => t.id === id)!
      t.status = 'ANSWERED'
      t.reply = reply.trim()
      t.replied_at = new Date().toISOString()
      return t
    })
  }

  cancel(principal: Principal, id: string, b: Bank & { reason: string }) {
    return this.change(principal, {kind:'order',id}, (a, actor) => {
      const r = a.orders!.find((r) => r.order.id === id)!
      if (r.order.status === 'CANCELLED') return orderView(r)
      if (!orderView(r).can_cancel_order) throw new ConflictException('Cannot cancel order')
      if (!b.reason?.trim()) throw new BadRequestException()
      const caseId = randomUUID()
      const c: SupportCaseDetail = {
        id: caseId,
        case_code: 'HUY-' + caseId,
        order_id: id,
        order_code: r.order.order_code,
        order_delivery_id: null,
        delivery_code: null,
        delivery_date: null,
        case_type: 'CANCEL_ADJUST',
        reason_code: 'CANCEL_ORDER',
        status: 'OPEN',
        description: b.reason.trim(),
        image_url: null,
        refund_account_no: null,
        refund_account_name: null,
        refund_bank_bin: null,
        handled_by_user_id: actor,
        created_at: new Date().toISOString(),
        resolved_at: null,
        estimated_refund_amount: r.payment.amount,
        items: [],
        refunds: [],
      }
      applyBank(c, b)
      newRefund(c, r)
      ;(a.cases ??= []).unshift(c)
      r.order.status = 'CANCELLED'
      r.order_deliveries.forEach((d) => (d.status = 'CANCELLED'))
      return orderView(r)
    })
  }

  bank(principal: Principal, id: string, b: Bank) {
    return this.change(principal, {kind:'case',id}, (a) => {
      const { c, r } = getCase(a, id)
      if (c.refunds.some((f) => ['PROCESSING', 'SUCCEEDED'].includes(f.status))) throw new ConflictException()
      applyBank(c, b)
      return caseView(c, r)
    })
  }

  resolve(
    principal: Principal,
    id: string,
    b: Bank & {
      decision: string
      delivery_failed_reason?: 'CARRIER_FAULT' | 'KITCHEN_FAULT' | 'CUSTOMER_ABSENT'
    },
  ) {
    return this.change(principal, {kind:'case',id}, (a, actor) => {
      const { c, r } = getCase(a, id)
      if (c.status !== 'OPEN' || c.refunds.some((f) => ['PROCESSING', 'SUCCEEDED'].includes(f.status)))
        throw new ConflictException()
      if (!['ACCEPT_REFUND', 'RESOLVE_NO_REFUND', 'REJECT_COMPLAINT'].includes(b.decision))
        throw new BadRequestException()
      if (b.delivery_failed_reason) {
        if(c.case_type!=='DELIVERY_FAILED') throw new BadRequestException()
        if (!['CARRIER_FAULT', 'KITCHEN_FAULT', 'CUSTOMER_ABSENT'].includes(b.delivery_failed_reason))
          throw new BadRequestException()
        c.reason_code = b.delivery_failed_reason
      }
      applyBank(c, b)
      if (b.decision === 'ACCEPT_REFUND') {
        if(c.reason_code==='CUSTOMER_ABSENT') throw new ConflictException('Ineligible delivery failure')
        if (!c.refund_bank_bin || !c.refund_account_no || !c.refund_account_name)
          throw new BadRequestException('Refund bank details required')
        if (!c.refunds.some((f) => ['PENDING', 'FAILED'].includes(f.status))) newRefund(c, r)
      } else {
        c.refunds.forEach((f) => {
          if (['PENDING', 'FAILED'].includes(f.status)) f.status = 'CANCELLED'
        })
        c.status = b.decision === 'REJECT_COMPLAINT' ? 'REJECTED' : 'RESOLVED'
        c.resolved_at = new Date().toISOString()
      }
      c.handled_by_user_id = actor
      return caseView(c, r)
    })
  }

  refund(principal: Principal, id: string, action: string, reason?: string) {
    if (principal.role !== 'ADMIN') throw new ForbiddenException('Chỉ quản trị viên được duyệt hoàn tiền.')
    return this.change(principal, {kind:'refund',id}, (a, actor) => {
      const c = a.cases!.find((c) => c.refunds.some((f) => f.id === id))!,
        r = getCase(a, c.id).r,
        f = c.refunds.find((f) => f.id === id)!
      const now = new Date().toISOString()
      // Repeat calls return the recorded outcome without generating another payout reference.
      if (
        (action === 'reject' && f.status === 'CANCELLED') ||
        (action === 'reconcile' && f.status === 'SUCCEEDED') ||
        (['approve', 'retry'].includes(action) && ['PROCESSING', 'SUCCEEDED'].includes(f.status))
      ) {
        return refundView(f, c, r, a)
      }
      if (action === 'reject') {
        if (!['PENDING', 'FAILED'].includes(f.status)) throw new ConflictException()
        f.status = 'CANCELLED'
        f.failure_reason = reason?.trim() || 'Quản trị viên từ chối'
        c.status = 'REJECTED'
        c.resolved_at = now
      } else {
        if (!['approve', 'retry', 'reconcile'].includes(action)) throw new NotFoundException()
        if (process.env.ENABLE_PAYMENT_SIMULATION !== 'true')
          throw new ForbiddenException('Refund simulation disabled')
        if (action === 'reconcile') {
          if (f.status !== 'PROCESSING') throw new ConflictException()
          f.status = 'SUCCEEDED'
          f.refunded_at = now
          c.status = 'RESOLVED'
          c.resolved_at = now
        } else {
          if (
            r.payment.status !== 'PAID' ||
            !Number.isSafeInteger(f.amount) ||
            f.amount <= 0 ||
            f.status !== (action === 'approve' ? 'PENDING' : 'FAILED') ||
            !f.bank_bin ||
            !f.account_no ||
            !f.account_name ||
            f.amount + refundView(f, c, r, a).already_refunded_amount > r.payment.amount
          )
            throw new ConflictException()
          f.status = 'PROCESSING'
          f.approved_at = now
          f.approved_by_user_id = actor
          f.payos_payout_id = 'SIM-' + randomUUID()
          f.failure_reason = null
        }
      }
      return refundView(f, c, r, a)
    })
  }
}
