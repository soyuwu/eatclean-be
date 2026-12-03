import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { AccountRepository } from '../account/account.repository'
import type { Principal } from '../auth/authorization'
import { addDays, toIsoDate } from '../catalog/schedule'
import { Operations, OperationsRepository } from '../operations/operations.repository'
import type { DeliveryStatus } from '../orders/types'
import type { SimulatedWebhookEvent } from './dispatch-types'

function packing(s: Operations, id: string) {
  for (const day of Object.values(s.production)) {
    const row = day.packings.find((p) => p.id === id)
    if (row) return { day, row }
  }
  throw new NotFoundException('Packing not found')
}

function batch(s: Operations, id: string) {
  const b = Object.values(s.production)
    .flatMap((p) => p.batches)
    .find((b) => b.id === id)
  if (!b) throw new NotFoundException('Batch not found')
  return b
}

function validDate(date: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw new BadRequestException('Invalid delivery date')
}

async function syncDelivery(
  accounts: AccountRepository,
  client: PoolClient,
  id: string,
  status: DeliveryStatus,
  missingIds: string[] = [],
) {
  const account = await accounts.lockMatching(client, { orders: [{ order_deliveries: [{ id }] }] })
  const r = account?.orders?.find((r) => r.order_deliveries.some((d) => d.id === id))
  const d = r?.order_deliveries.find((d) => d.id === id)
  if (!account || !r || !d) throw new NotFoundException('Order delivery missing')
  d.status = status
  r.order.status = r.order_deliveries.every((d) => d.status === 'DELIVERED') ? 'COMPLETED' : 'IN_FULFILLMENT'
  if (status === 'FAILED' || missingIds.length) {
    const caseId = randomUUID()
    const items = r.order_items
      .filter((i) => missingIds.includes(i.id))
      .map((i) => ({
        id: randomUUID(),
        support_case_id: caseId,
        order_item_id: i.id,
        quantity: i.quantity,
        item_name: i.dish_name ?? i.add_on_name ?? '',
        item_type: i.item_type,
        unit_price: i.unit_price,
      }))
    ;(account.cases ??= []).unshift({
      id: caseId,
      case_code: 'CS-' + caseId,
      order_id: r.order.id,
      order_code: r.order.order_code,
      order_delivery_id: id,
      delivery_code: d.delivery_code,
      delivery_date: d.delivery_date,
      case_type: status === 'FAILED' ? 'DELIVERY_FAILED' : 'SHORTAGE',
      reason_code: null,
      status: 'OPEN',
      description: status === 'FAILED' ? 'Giao hàng thất bại' : 'Thiếu món khi đóng gói',
      image_url: null,
      refund_bank_bin: null,
      refund_account_no: null,
      refund_account_name: null,
      handled_by_user_id: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
      estimated_refund_amount:
        status === 'FAILED' ? d.delivery_fee : items.reduce((n, i) => n + i.quantity * i.unit_price, 0),
      items,
      refunds: [],
    })
  }
  await accounts.save(client, account.user.id, account)
}

@Injectable()
export class FulfillmentService {
  constructor(
    private readonly ops: OperationsRepository,
    private readonly accountRepository: AccountRepository,
  ) {}

  async production(date: string) {
    validDate(date)
    return (
      (await this.ops.read()).production[date] ?? {
        delivery_date: date,
        batches: [],
        packings: [],
        cold_storage_slots: [],
      }
    )
  }

  async qc(id: string, input: { core_temp_c: number; qc_note: string }) {
    if (!Number.isFinite(input.core_temp_c) || typeof input.qc_note !== 'string')
      throw new BadRequestException()
    return this.ops.update((s) => {
      const b = batch(s, id)
      if (b.status === 'PORTIONED') throw new ConflictException()
      b.core_temp_c = input.core_temp_c
      b.qc_note = input.qc_note.trim()
      if (input.core_temp_c > 5) {
        b.status = 'IN_PROGRESS'
        return { passed: false, message: 'Nhiệt độ lõi vượt 5°C.' }
      }
      b.status = 'QC_PASSED'
      b.cooked_at = new Date().toISOString()
      b.expiry_date = [
        toIsoDate(addDays(new Date(), b.shelf_life_days)),
        ...b.material_lots.flatMap((l) => (l.expiry_date ? [l.expiry_date] : [])),
      ].sort()[0]
      return { passed: true, message: 'Đã ghi nhận QC.' }
    })
  }

  async portion(id: string) {
    return this.ops.update((s) => {
      const b = batch(s, id)
      if (b.status === 'PORTIONED') return
      if (b.status !== 'QC_PASSED' || !b.expiry_date || b.expiry_date < b.delivery_date)
        throw new ConflictException()
      b.status = 'PORTIONED'
    })
  }

  async check(id: string, item: string, mode: string) {
    if (!['CHECK', 'MISSING'].includes(mode)) throw new BadRequestException()
    return this.ops.update((s) => {
      const { row } = packing(s, id)
      if (row.packed_at) throw new ConflictException()
      const i = row.items.find((i) => i.id === item)
      if (!i) throw new NotFoundException()
      if (mode === 'CHECK') {
        i.is_checked = !i.is_checked
        i.is_missing = false
      } else {
        i.is_missing = !i.is_missing
        i.is_checked = false
      }
    })
  }

  async complete(principal: Principal, id: string, slotId: string) {
    const actor = principal.id
    return this.ops.update(async (s, client) => {
      const { day, row } = packing(s, id)
      if (row.packed_at) return
      const slot = day.cold_storage_slots.find((slot) => slot.id === slotId)
      const rec = s.dispatch[day.delivery_date]?.find((r) => r.order_delivery_id === row.order_delivery_id)
      for (const item of row.items.filter((i) => i.is_checked)) {
        const matching = day.batches.filter((b) => b.dish_name === item.dish_name)
        if (
          matching.some(
            (b) => b.status !== 'PORTIONED' || !b.expiry_date || b.expiry_date < day.delivery_date,
          )
        )
          throw new ConflictException('Batch must be portioned and within shelf life on the delivery date')
      }
      if (
        !rec ||
        !row.tracking_code ||
        row.items.some((i) => !i.is_checked && !i.is_missing) ||
        !slot ||
        slot.used_bags >= slot.capacity_bags ||
        slot.delivery_zone_id !== rec.delivery_zone_id
      )
        throw new ConflictException('Packing checklist or storage slot invalid')
      slot.used_bags++
      row.packed_at = new Date().toISOString()
      row.packed_by_user_id = actor
      row.cold_storage_slot_id = slot.id
      row.delivery_status = rec.delivery_status = 'PACKED'
      rec.cold_storage_slot_code = slot.code
      await syncDelivery(
        this.accountRepository,
        client,
        row.order_delivery_id,
        'PACKED',
        row.items.filter((i) => i.is_missing).map((i) => i.order_item_id),
      )
    })
  }

  async dispatch(date: string) {
    validDate(date)
    return { delivery_date: date, records: (await this.ops.read()).dispatch[date] ?? [] }
  }

  async retry(id: string) {
    return this.ops.update((s) => {
      const { row } = packing(s, id)
      const rec = s.dispatch[row.delivery_date]?.find((r) => r.order_delivery_id === id)
      if (!rec) throw new NotFoundException()
      if (rec.shipment_status === 'BOOKED' && !rec.api_last_error) return
      if (rec.delivery_status === 'DELIVERED' || rec.delivery_status === 'OUT_FOR_DELIVERY')
        throw new ConflictException()
      rec.rebooked_from_tracking_code = rec.tracking_code
      rec.tracking_code = row.tracking_code = 'SIM-' + randomUUID()
      rec.shipment_id = randomUUID()
      rec.shipment_status = 'BOOKED'
      rec.api_last_error = null
      rec.api_retry_count++
    })
  }

  async event(b: { order_delivery_id: string; event: SimulatedWebhookEvent }) {
    if (process.env.ENABLE_CARRIER_SIMULATION !== 'true')
      throw new ForbiddenException('Carrier simulation disabled')
    if (!['PICKED_UP', 'DELIVERED', 'FAILED', 'CANCELLED'].includes(b.event)) throw new BadRequestException()
    return this.ops.update(async (s, client) => {
      const { row } = packing(s, b.order_delivery_id)
      const rec = s.dispatch[row.delivery_date]?.find((r) => r.order_delivery_id === row.order_delivery_id)
      if (!rec?.shipment_id) throw new NotFoundException()
      if (rec.events[0]?.status === b.event) return { message: 'Đã ghi nhận sự kiện.' }
      if (b.event === 'CANCELLED') {
        if (!['PLANNED', 'PACKED'].includes(rec.delivery_status)) throw new ConflictException()
        rec.rebooked_from_tracking_code = rec.tracking_code
        rec.tracking_code = row.tracking_code = 'SIM-' + randomUUID()
        rec.shipment_id = randomUUID()
        rec.shipment_status = 'BOOKED'
      } else {
        if (rec.delivery_status !== (b.event === 'PICKED_UP' ? 'PACKED' : 'OUT_FOR_DELIVERY'))
          throw new ConflictException()
        row.delivery_status = rec.delivery_status = b.event === 'PICKED_UP' ? 'OUT_FOR_DELIVERY' : b.event
        rec.shipment_status = b.event === 'PICKED_UP' ? 'IN_TRANSIT' : b.event
        await syncDelivery(this.accountRepository, client, row.order_delivery_id, rec.delivery_status)
      }
      const now = new Date().toISOString()
      rec.events.unshift({
        id: randomUUID(),
        shipment_id: rec.shipment_id,
        external_event_id: randomUUID(),
        status: b.event,
        raw_payload: JSON.stringify({ event: b.event }),
        occurred_at: now,
        received_at: now,
      })
      return { message: 'Đã cập nhật trạng thái giao hàng.' }
    })
  }
}
