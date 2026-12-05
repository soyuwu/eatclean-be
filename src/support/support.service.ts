import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { AccountView } from '../account/account-view'
import { AccountService } from '../account/account.service'
import { parseIsoDate, toIsoDate } from '../catalog/schedule'
import { validateRequest } from '../validation/request-validation'
import { ComplaintDto } from './complaint.dto'
import type {
  ComplaintEligibleDelivery,
  ConsultationTicket,
  CreateConsultationRequest,
  SubmitComplaintRequest,
  SubmitRefundAccountRequest,
  SupportCaseDetail,
} from './types'

function eligible(state: AccountView): ComplaintEligibleDelivery[] {
  return (state.orders ?? []).flatMap((r) =>
    r.order_deliveries.flatMap((d) => {
      const age = Math.round(
        (parseIsoDate(toIsoDate(new Date())).getTime() - parseIsoDate(d.delivery_date).getTime()) / 86400000,
      )
      if (d.status !== 'DELIVERED' || age < 0 || age >= 5) return []
      if (r.payment.status !== 'PAID') return []
      const claimed = new Map<string, number>()
      for (const c of state.cases ?? []) {
        if (c.order_delivery_id !== d.id || c.status === 'REJECTED') continue
        if (!c.refunds.some((f) => ['PENDING', 'PROCESSING', 'SUCCEEDED'].includes(f.status))) continue
        for (const item of c.items) {
          claimed.set(item.order_item_id, (claimed.get(item.order_item_id) ?? 0) + item.quantity)
        }
      }
      return [
        {
          order_id: r.order.id,
          order_code: r.order.order_code,
          order_delivery_id: d.id,
          delivery_code: d.delivery_code,
          delivery_date: d.delivery_date,
          delivery_status: 'DELIVERED' as const,
          package_name: r.package_name,
          package_price: r.order.package_price,
          total_main_dishes: r.order_items.filter((i) => i.item_type === 'DISH').length,
          days_remaining: 5 - age,
          has_open_complaint: !!state.cases?.some((c) => c.order_delivery_id === d.id && c.status === 'OPEN'),
          items: r.order_items
            .filter((i) => i.day_sequence === d.day_sequence)
            .map((i) => ({
              order_item_id: i.id,
              meal_slot: i.meal_slot,
              item_type: i.item_type,
              name: i.dish_name ?? i.add_on_name!,
              max_quantity: Math.max(0, i.quantity - (claimed.get(i.id) ?? 0)),
              unit_price: i.unit_price,
            }))
            .filter((i) => i.max_quantity > 0),
        },
      ]
    }),
  )
}

function bank(b: Omit<SubmitRefundAccountRequest, 'support_case_id'>) {
  if (
    ![b.refund_bank_bin, b.refund_account_name, b.refund_account_no].every(
      (v) => typeof v === 'string' && v.trim(),
    )
  )
    throw new BadRequestException('Missing bank details')
  return {
    refund_bank_bin: b.refund_bank_bin.trim(),
    refund_account_name: b.refund_account_name.trim(),
    refund_account_no: b.refund_account_no.trim(),
  }
}

@Injectable()
export class SupportService {
  constructor(private readonly accounts: AccountService) {}

  consultations(h: string) {
    return this.accounts.readOptional('consultations',h, (s) => s.consultations ?? [], [])
  }

  ask(h: string, b: CreateConsultationRequest) {
    if (![b.topic, b.question].every((v) => typeof v === 'string' && v.trim()))
      throw new BadRequestException()
    return this.accounts.access('consultations',
      h,
      (s) => {
        const ticket: ConsultationTicket = {
          id: randomUUID(),
          ticket_code: 'TV-' + randomUUID(),
          topic: b.topic.trim(),
          question: b.question.trim(),
          status: 'OPEN',
          reply: null,
          created_at: new Date().toISOString(),
          replied_at: null,
          user_id: s.user.id,
        }
        ;(s.consultations ??= []).unshift(ticket)
        return ticket
      },
      true,
    )
  }

  cases(h: string) {
    return this.accounts.access('care',h, (s) => s.cases ?? [])
  }

  deliveries(h: string) {
    return this.accounts.access('care',h, eligible)
  }

  complain(h: string, b: SubmitComplaintRequest) {
    return this.accounts.access('care',
      h,
      (s) => {
        const d = eligible(s).find(
          (d) => d.order_delivery_id === b.order_delivery_id && d.order_id === b.order_id,
        )
        if (!d) throw new NotFoundException()
        if (d.has_open_complaint) throw new ConflictException()
        validateRequest(ComplaintDto, { items: b.items, description: b.description })
        if (
          !['MISSING_ITEM', 'WRONG_ITEM', 'DAMAGED', 'QUALITY', 'OTHER'].includes(b.reason_code) ||
          !b.image_url ||
          new Set(b.items.map((i) => i.order_item_id)).size !== b.items.length
        )
          throw new BadRequestException()
        const id = randomUUID()
        const items = b.items.map((i) => {
          const item = d.items.find((opt) => opt.order_item_id === i.order_item_id)
          if (!item || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > item.max_quantity)
            throw new BadRequestException()
          return {
            id: randomUUID(),
            support_case_id: id,
            order_item_id: item.order_item_id,
            quantity: i.quantity,
            item_type: item.item_type,
            item_name: item.name,
            unit_price: item.unit_price,
          }
        })
        const record: SupportCaseDetail = {
          id,
          case_code: 'KN-' + id,
          case_type: 'COMPLAINT',
          order_id: d.order_id,
          order_code: d.order_code,
          order_delivery_id: d.order_delivery_id,
          delivery_code: d.delivery_code,
          delivery_date: d.delivery_date,
          reason_code: b.reason_code,
          status: 'OPEN',
          description: b.description.trim(),
          image_url: b.image_url,
          ...bank(b),
          handled_by_user_id: null,
          created_at: new Date().toISOString(),
          resolved_at: null,
          estimated_refund_amount: items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0),
          items,
          refunds: [],
        }
        ;(s.cases ??= []).unshift(record)
        return record
      },
      true,
    )
  }

  updateBank(h: string, id: string, b: SubmitRefundAccountRequest) {
    return this.accounts.access('care',
      h,
      (s) => {
        const c = s.cases?.find((c) => c.id === id)
        if (!c) throw new NotFoundException()
        if (c.status === 'REJECTED' || c.refunds.some((r) => ['PROCESSING', 'SUCCEEDED'].includes(r.status)))
          throw new ConflictException()
        const details = bank(b)
        for (const refund of c.refunds.filter((f) => f.status === 'PENDING' || f.status === 'FAILED')) {
          refund.bank_bin = details.refund_bank_bin
          refund.account_name = details.refund_account_name
          refund.account_no = details.refund_account_no
        }
        return Object.assign(c, details)
      },
      true,
    )
  }
}
