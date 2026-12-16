import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { EntityManager } from 'typeorm'
import type { AccountView } from '../account/account-view'
import { AccountService } from '../account/account.service'
import { CatalogService } from '../catalog/catalog.service'
import { buildFiveDaySchedule, isDeliveryDateDisabled, parseIsoDate, toIsoDate } from '../catalog/schedule'
import type { WeeklyMenu } from '../catalog/types'
import { validateRequest } from '../validation/request-validation'
import { buildSepayPaymentInstruction } from '../webhooks/sepay'
import type { CustomerShipment, SubmitReviewRequest } from './detail'
import { loadCustomerShipments } from './shipment.repository'
import { OrderLinesDto, OrderShippingDto } from './order.dto'
import type { CheckoutOrderRecord, CreateOrderRequest } from './types'

function findOrder(state: AccountView, code: string) {
  const row = state.orders?.find((r) => r.order.order_code === code)
  if (!row) throw new NotFoundException()
  return row
}

async function detail(
  record: CheckoutOrderRecord,
  state: AccountView,
  manager: EntityManager,
  shipments?: Map<string, CustomerShipment>,
) {
  const deliveryShipments = shipments ?? await loadCustomerShipments(
    manager, record.order_deliveries.map((d) => d.id),
  )
  const { order, package_name, package_code, payment } = record
  return {
    order,
    package_name,
    package_code,
    payment,
    total_paid_amount: payment.status === 'PAID' ? payment.amount : 0,
    deliveries: record.order_deliveries.map((d) => ({
      ...d,
      shipment: deliveryShipments.get(d.id) ?? null,
      review: state.reviews?.find((r) => r.order_delivery_id === d.id) ?? null,
      meals: record.order_items
        .filter((i) => i.day_sequence === d.day_sequence && i.item_type === 'DISH')
        .map((i) => ({
          id: i.id,
          meal_slot: i.meal_slot,
          dish_name: i.dish_name,
          kcal: state.dishCalories?.[i.dish_id!] ?? 0,
        })),
    })),
  }
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly accounts: AccountService,
    private readonly catalog: CatalogService,
  ) {}

  private schedule(
    start: string,
    menus: WeeklyMenu[],
    placed = new Date(),
  ) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
      toIsoDate(parseIsoDate(start)) !== start ||
      isDeliveryDateDisabled(parseIsoDate(start), placed)
    )
      throw new BadRequestException('Invalid delivery date')
    const schedule = buildFiveDaySchedule(start, menus)
    if (schedule.some((d) => !d.is_menu_published)) throw new BadRequestException('Unpublished delivery week')
    return schedule
  }

  async create(h: string, b: CreateOrderRequest) {
    const record = await this.accounts.access('orders',
      h,
      async (state,manager) => {
        const {catalog,dishes,addons}=await this.catalog.snapshot(manager)
        const fee=(await this.catalog.quote(b.delivery_zone_id,manager)).delivery_fee_per_day
        const pkg = catalog.packages.find((p) => p.id === b.package_id)
        if (!pkg) throw new BadRequestException()
        validateRequest(OrderShippingDto, b)
        const schedule = this.schedule(b.delivery_dates[0], catalog.weekly_menus)
        if (schedule.some((d, i) => d.delivery_date !== b.delivery_dates[i]))
          throw new BadRequestException('Invalid schedule')
        const id = randomUUID()
        const code = 'EC-' + randomUUID()
        const now = new Date().toISOString()
        const used = new Set<string>()
        let amount = pkg.price + fee * 5
        validateRequest(OrderLinesDto, { items: b.items })
        const items = b.items.map((item) => {
          if (
            !schedule.some((d) => d.day_sequence === item.day_sequence) ||
            !pkg.meal_slots.some((s) => s.meal_slot === item.meal_slot)
          )
            throw new BadRequestException()
          const common = {
            id: randomUUID(),
            order_id: id,
            day_sequence: item.day_sequence,
            meal_slot: item.meal_slot,
            item_type: item.item_type,
            quantity: item.quantity,
          }
          if (item.item_type === 'ADDON') {
            const product = addons.find((p) => p.id === item.add_on_product_id)
            if (!product) throw new BadRequestException()
            amount += product.price * item.quantity
            return {
              ...common,
              slot_index: null,
              dish_id: null,
              add_on_product_id: product.id,
              add_on_name: product.name,
              unit_price: product.price,
            }
          }
          const slot = pkg.meal_slots.find((s) => s.meal_slot === item.meal_slot)
          const dish = dishes.find((d) => d.id === item.dish_id && d.is_active)
          const key = [item.day_sequence, item.meal_slot, item.slot_index].join('/')
          if (
            item.item_type !== 'DISH' ||
            !dish ||
            !slot ||
            item.quantity !== 1 ||
            !Number.isInteger(item.slot_index) ||
            item.slot_index! < 1 ||
            item.slot_index! > slot.dish_count ||
            used.has(key)
          )
            throw new BadRequestException()
          used.add(key)
          return {
            ...common,
            slot_index: item.slot_index,
            dish_id: dish.id,
            dish_name: dish.name,
            add_on_product_id: null,
            unit_price:
              Math.floor(pkg.price / pkg.total_meals) + (used.size <= pkg.price % pkg.total_meals ? 1 : 0),
          }
        })
        if (used.size !== pkg.meal_slots.reduce((sum, s) => sum + s.dish_count * 5, 0))
          throw new BadRequestException('Incomplete package')
        const record: CheckoutOrderRecord = {
          order: {
            id,
            order_code: code,
            customer_profile_id: state.customer_profile!.id,
            package_id: pkg.id,
            package_price: pkg.price,
            ship_to_name: b.ship_to_name.trim(),
            ship_to_phone: b.ship_to_phone.trim(),
            ship_to_address: b.ship_to_address.trim(),
            delivery_zone_id: b.delivery_zone_id,
            custom_count: b.custom_count,
            allergen_confirmed_at: b.allergen_confirmed_at ? now : null,
            status: 'PLACED',
            placed_at: now,
            confirmed_at: null,
            rescheduled_at: null,
          },
          package_name: pkg.name,
          package_code: pkg.code,
          order_items: items,
          order_deliveries: schedule.map((d) => ({
            id: randomUUID(),
            order_id: id,
            delivery_day_plan_id: null,
            delivery_code: code + '-' + d.day_sequence,
            day_sequence: d.day_sequence,
            delivery_date: d.delivery_date,
            original_delivery_date: d.delivery_date,
            delivery_fee: fee,
            status: 'SCHEDULED',
          })),
          payment: {
            id: randomUUID(),
            order_id: id,
            payos_order_code: Date.now(),
            payment_link_id: null,
            transaction_ref: null,
            amount,
            status: 'UNPAID',
            expires_at: new Date(Date.now() + 15 * 60000).toISOString(),
            paid_at: null,
          },
        }
        ;(state.orders ??= []).unshift(record)
        return record
      },
      true,
      () => (Array.isArray(b.delivery_dates) ? b.delivery_dates : []),
    )
    return {
      ...record,
      payment_simulation_enabled: process.env.ENABLE_PAYMENT_SIMULATION === 'true',
      payment_instruction: buildSepayPaymentInstruction(record.payment),
    }
  }

  list(h: string) {
    return this.accounts.access('orders',h, async (s, manager) => {
      const records = s.orders ?? []
      const shipments = await loadCustomerShipments(
        manager, records.flatMap((r) => r.order_deliveries.map((d) => d.id)),
      )
      return Promise.all(records.map((r) => detail(r, s, manager, shipments)))
    })
  }

  checkout(h: string, code: string) {
    return this.accounts.access('orders',
      h,
      (s) => {
        const r = findOrder(s, code)
        if (r.payment.status === 'UNPAID' && Date.parse(r.payment.expires_at) <= Date.now())
          r.payment.status = 'EXPIRED'
        return {
          ...r,
          payment_simulation_enabled: process.env.ENABLE_PAYMENT_SIMULATION === 'true',
          payment_instruction: buildSepayPaymentInstruction(r.payment),
        }
      },
      true,
    )
  }

  get(h: string, code: string) {
    return this.accounts.access('orders',h, (s, manager) => detail(findOrder(s, code), s, manager))
  }

  async reschedule(h: string, code: string, start: string) {
    const menus = (await this.catalog.getCatalog()).weekly_menus
    return this.accounts.access('orders',
      h,
      (s, manager) => {
        const r = findOrder(s, code)
        if (
          toIsoDate(new Date(r.order.placed_at)) !== toIsoDate(new Date()) ||
          r.order_deliveries.some((d) => d.status !== 'SCHEDULED')
        )
          throw new ConflictException()
        const schedule = this.schedule(start, menus)
        r.order_deliveries.forEach((d, i) => (d.delivery_date = schedule[i].delivery_date))
        r.order.rescheduled_at = new Date().toISOString()
        return detail(r, s, manager)
      },
      true,
      () => this.schedule(start, menus).map((d) => d.delivery_date),
    )
  }

  paid(h: string, code: string) {
    if (process.env.ENABLE_PAYMENT_SIMULATION !== 'true')
      throw new ForbiddenException('Payment simulation is disabled')
    return this.accounts.access('orders',
      h,
      (s) => {
        const r = findOrder(s, code)
        if (r.payment.status === 'PAID') return r
        if (
          r.order.status !== 'PLACED' ||
          r.payment.status !== 'UNPAID' ||
          Date.parse(r.payment.expires_at) <= Date.now()
        )
          throw new ConflictException()
        r.payment.status = 'PAID'
        r.payment.paid_at = r.order.confirmed_at = new Date().toISOString()
        r.payment.transaction_ref = 'SIM-' + randomUUID()
        r.order.status = 'CONFIRMED'
        return r
      },
      true,
      (s) => {
        const r = findOrder(s, code)
        return r.payment.status === 'PAID' ? [] : r.order_deliveries.map((d) => d.delivery_date)
      },
    )
  }

  expire(h: string, code: string) {
    return this.accounts.access('orders',
      h,
      (s) => {
        const r = findOrder(s, code)
        if (r.payment.status !== 'UNPAID' && r.payment.status !== 'EXPIRED') throw new ConflictException()
        r.payment.status = 'EXPIRED'
        r.payment.expires_at = new Date().toISOString()
        return r
      },
      true,
    )
  }

  async renew(h: string, code: string) {
    const record = await this.accounts.access('orders',
      h,
      (s) => {
        const r = findOrder(s, code)
        if (r.order.status !== 'PLACED' || Date.now() - Date.parse(r.order.placed_at) >= 86400000)
          throw new ConflictException()
        if (r.payment.status === 'EXPIRED') r.payment = {...r.payment,id:randomUUID(),payment_link_id:null,transaction_ref:null,paid_at:null}
        r.payment.expires_at = new Date(Date.now() + 15 * 60000).toISOString()
        r.payment.status = 'UNPAID'
        return r
      },
      true,
    )
    return {
      ...record,
      payment_simulation_enabled: process.env.ENABLE_PAYMENT_SIMULATION === 'true',
      payment_instruction: buildSepayPaymentInstruction(record.payment),
    }
  }

  cancel(
    h: string,
    code: string,
    b: {
      reason?: string
      refund_bank_bin?: string
      refund_account_no?: string
      refund_account_name?: string
    },
  ) {
    return this.accounts.access('care',
      h,
      (s, manager) => {
        const r = findOrder(s, code)
        if (r.order.status === 'CANCELLED') return detail(r, s, manager)
        if (r.order.status === 'PLACED' && ['UNPAID', 'EXPIRED'].includes(r.payment.status)) {
          if (r.order_deliveries.some((d) => d.status !== 'SCHEDULED'))
            throw new ConflictException('Order already in fulfillment')
          r.order.status = 'CANCELLED'
          r.payment.status = 'CANCELLED'
          r.order_deliveries.forEach((d) => (d.status = 'CANCELLED'))
          return detail(r, s, manager)
        }
        const deadline = parseIsoDate(r.order_deliveries[0].delivery_date)
        deadline.setDate(deadline.getDate() - 3)
        deadline.setHours(23, 59, 59, 999)
        if (
          r.order.status !== 'CONFIRMED' ||
          r.order_deliveries.some((d) => d.status !== 'SCHEDULED') ||
          Date.now() > deadline.getTime()
        )
          throw new ConflictException('Order cancellation window closed')
        const id = randomUUID()
        ;(s.cases ??= []).unshift({
          id,
          case_code: 'HUY-' + id,
          order_id: r.order.id,
          order_code: code,
          order_delivery_id: null,
          delivery_code: null,
          delivery_date: null,
          case_type: 'CANCEL_ADJUST',
          reason_code: 'CANCEL_ORDER',
          status: 'OPEN',
          description: b?.reason?.trim() || 'Khách yêu cầu hủy đơn',
          image_url: null,
          refund_bank_bin: b?.refund_bank_bin ?? null,
          refund_account_name: b?.refund_account_name ?? null,
          refund_account_no: b?.refund_account_no ?? null,
          handled_by_user_id: null,
          created_at: new Date().toISOString(),
          resolved_at: null,
          estimated_refund_amount: r.payment.amount,
          items: [],
          refunds: [],
        })
        r.order.status = 'CANCELLED'
        r.order_deliveries.forEach((d) => (d.status = 'CANCELLED'))
        return detail(r, s, manager)
      },
      true,
    )
  }

  review(h: string, b: SubmitReviewRequest) {
    return this.accounts.access('orders',
      h,
      (s) => {
        const d = s.orders?.flatMap((r) => r.order_deliveries).find((d) => d.id === b.order_delivery_id)
        if (!d) throw new NotFoundException()
        if (d.status !== 'DELIVERED' || s.reviews?.some((r) => r.order_delivery_id === d.id))
          throw new ConflictException()
        if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5 || typeof b.comment !== 'string')
          throw new BadRequestException()
        const review = {
          id: randomUUID(),
          order_delivery_id: d.id,
          customer_profile_id: s.customer_profile!.id,
          rating: b.rating,
          comment: b.comment.trim(),
          created_at: new Date().toISOString(),
        }
        ;(s.reviews ??= []).push(review)
        return review
      },
      true,
    )
  }
}
