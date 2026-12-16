import { OrdersEntity } from '../database/orders.entities'
import { DeliveryDayPlansEntity } from '../database/dashboard.entities'
import { CarriersEntity } from '../database/fulfillment.entities'
import { Injectable, NotFoundException } from '@nestjs/common'
import { EntityManager, In } from 'typeorm'
import { DatabaseService } from '../database.service'
import { rows, omit, writeChanges } from '../database/rows'
import type { ProductionBatchDetail, ProductionPackingData } from './production-types'
import type { DispatchDeliveryRecord } from './dispatch-types'

export interface FulfillmentDay {
  production: ProductionPackingData
  dispatch: DispatchDeliveryRecord[]
}

export async function loadBatch(manager: EntityManager, id: string) {
  const [batch] = await rows(manager, 'production_batches', { where: { id } })
  if (!batch) return
  const plan = await manager.findOneByOrFail(DeliveryDayPlansEntity, { id: batch.delivery_day_plan_id })
  const material_lots = await manager.query(
    `SELECT b.id,b.production_batch_id,b.inventory_lot_id,b.used_qty,
    l.lot_code,l.expiry_date::text,l.ingredient_id,i.name AS ingredient_name,i.unit FROM batch_material_lots b
    JOIN inventory_lots l ON l.id=b.inventory_lot_id JOIN ingredients i ON i.id=l.ingredient_id
    WHERE b.production_batch_id=$1 ORDER BY b.id`,
    [id],
  )
  return {
    ...batch,
    delivery_date: plan.delivery_date,
    material_requirements: await rows(manager, 'production_batch_requirements', {
      where: { production_batch_id: id }, order: { ingredient_id: 'ASC' },
    }),
    material_lots: material_lots.map((l: { used_qty: string }) => ({ ...l, used_qty: Number(l.used_qty) })),
  } as ProductionBatchDetail
}

export async function persistIssue(
  manager: EntityManager,
  batch: ProductionBatchDetail,
  lotId: string,
  qty: number,
) {
  const trace = batch.material_lots[batch.material_lots.length - 1]
  await manager.query(
    `INSERT INTO batch_material_lots(id,production_batch_id,inventory_lot_id,used_qty)
    VALUES($1,$2,$3,$4) ON CONFLICT(production_batch_id,inventory_lot_id) DO UPDATE
    SET used_qty=batch_material_lots.used_qty+excluded.used_qty`,
    [trace.id, batch.id, lotId, qty],
  )
  await manager.update('production_batches', batch.id, { status: batch.status })
}

export function emptyDay(date: string): FulfillmentDay {
  return {
    production: { delivery_date: date, batches: [], packings: [], cold_storage_slots: [] },
    dispatch: [],
  }
}

export async function loadDay(manager: EntityManager, date: string): Promise<FulfillmentDay> {
  const day = emptyDay(date)
  const plan = await manager.findOneBy(DeliveryDayPlansEntity, { delivery_date: date })
  if (!plan) return day
  const batchIds = await rows(manager, 'production_batches', {
    select: ['id'],
    where: { delivery_day_plan_id: plan.id },
    order: { id: 'ASC' },
  })
  for (const b of batchIds) day.production.batches.push((await loadBatch(manager, b.id))!)
  const slots = await rows(manager, 'cold_storage_slots', {
    where: { delivery_day_plan_id: plan.id },
    order: { code: 'ASC' },
  })
  const deliveries = await rows(manager, 'order_deliveries', {
    where: { delivery_day_plan_id: plan.id },
    order: { delivery_code: 'ASC' },
  })
  const where = { order_delivery_id: In(deliveries.map((d) => d.id)) }
  const packings = await rows(manager, 'order_packings', { where })
  const shipments = await rows(manager, 'shipments', { where, order: { booked_at: 'DESC', id: 'ASC' } })
  const events = await rows(manager, 'shipment_events', {
    where: { shipment_id: In(shipments.map((s) => s.id)) },
    order: { received_at: 'DESC', id: 'ASC' },
  })
  const zones = await rows(manager, 'delivery_zones')
  for (const s of slots)
    day.production.cold_storage_slots.push({
      ...omit(s, 'delivery_day_plan_id'),
      zone_name: zones.find((z) => z.id === s.delivery_zone_id)!.name,
      used_bags: packings.filter((p) => p.cold_storage_slot_id === s.id).length,
    } as ProductionPackingData['cold_storage_slots'][number])
  for (const delivery of deliveries) {
    const order = await manager.findOneByOrFail(OrdersEntity, { id: delivery.order_id })
    const packing = packings.find((p) => p.order_delivery_id === delivery.id)!
    const attempts = shipments.filter((s) => s.order_delivery_id === delivery.id)
    const shipment = attempts.find((s) => s.is_active) ?? attempts[0]
    const carrier = shipment && (await manager.findOneBy(CarriersEntity, { id: shipment.carrier_id }))
    const shared = {
      order_delivery_id: delivery.id,
      delivery_code: delivery.delivery_code,
      order_code: order.order_code,
      delivery_date: date,
      delivery_status: delivery.status,
      ship_to_name: order.ship_to_name,
      ship_to_phone: order.ship_to_phone,
      ship_to_address: order.ship_to_address,
      zone_name: zones.find((z) => z.id === order.delivery_zone_id)!.name,
      tracking_code: shipment?.tracking_code ?? null,
    }
    const items = await manager.query(
      `SELECT p.id,p.order_packing_id,p.order_item_id,p.is_checked,p.is_missing,i.meal_slot,
      coalesce(i.dish_name,i.add_on_name) AS dish_name FROM order_packing_items p JOIN order_items i ON i.id=p.order_item_id
      WHERE p.order_packing_id=$1 ORDER BY i.position`,
      [packing.id],
    )
    day.production.packings.push({
      ...packing,
      ...shared,
      day_sequence: delivery.day_sequence,
      items,
    } as ProductionPackingData['packings'][number])
    day.dispatch.push({
      ...shared,
      delivery_zone_id: order.delivery_zone_id,
      cold_storage_slot_code: slots.find((s) => s.id === packing.cold_storage_slot_id)?.code ?? null,
      shipment_id: shipment?.id ?? null,
      carrier_code: carrier?.code === 'SIMULATED' ? null : (carrier?.code ?? null),
      carrier_name: carrier?.name ?? null,
      shipment_status: shipment?.status ?? null,
      rebooked_from_tracking_code: shipment?.rebooked_from_tracking_code ?? null,
      api_retry_count: shipment?.api_retry_count ?? 0,
      api_last_error: shipment?.api_last_error ?? null,
      events: events.filter((e) => attempts.some((s) => s.id === e.shipment_id)),
    } as DispatchDeliveryRecord)
  }
  return day
}

export async function saveDay(
  manager: EntityManager,
  planId: string,
  before: FulfillmentDay,
  after: FulfillmentDay,
) {
  function dayRows({ production: p }: FulfillmentDay) {
    return {
      production_batches: p.batches,
      production_batch_requirements: p.batches.flatMap((b) => b.material_requirements),
      cold_storage_slots: p.cold_storage_slots.map((s) => ({ ...s, delivery_day_plan_id: planId })),
      order_packings: p.packings,
      order_packing_items: p.packings.flatMap((p) => p.items),
    }
  }
  const old = dayRows(before),
    current = dayRows(after)
  for (const t of Object.keys(current) as (keyof typeof current)[])
    await writeChanges(manager, t, old[t], current[t])
  for (const rec of after.dispatch) {
    const previous = before.dispatch.find((r) => r.order_delivery_id === rec.order_delivery_id)
    if (previous?.shipment_id && previous.shipment_id !== rec.shipment_id)
      await manager.update('shipments', previous.shipment_id, { is_active: null, status: previous.shipment_status === 'FAILED' ? 'FAILED' : 'CANCELLED' })
    const asRow = (r: DispatchDeliveryRecord) => ({
      id: r.shipment_id,
      order_delivery_id: r.order_delivery_id,
      carrier_id: 'simulation',
      tracking_code: r.tracking_code,
      status: r.shipment_status,
      rebooked_from_tracking_code: r.rebooked_from_tracking_code,
      api_last_error: r.api_last_error,
      api_retry_count: r.api_retry_count,
      is_active: r.shipment_status === 'FAILED' ? null : true,
    })
    await writeChanges(
      manager,
      'shipments',
      previous && previous.shipment_id === rec.shipment_id ? [asRow(previous)] : [],
      [asRow(rec)],
    )
    await writeChanges(manager, 'shipment_events', previous?.events ?? [], rec.events)
  }
}

@Injectable()
export class FulfillmentRepository {
  constructor(private readonly db: DatabaseService) {}
  read(date: string) {
    return this.db.source.transaction('REPEATABLE READ', (m) => loadDay(m, date))
  }
  edit<T>(
    kind: 'batch' | 'packing',
    id: string,
    work: (day: FulfillmentDay, manager: EntityManager) => T | Promise<T>,
  ) {
    return this.db.operationsTransaction(async (manager) => {
      const sql =
        kind === 'batch'
          ? 'SELECT delivery_day_plan_id AS id FROM production_batches WHERE id=$1'
          : 'SELECT d.delivery_day_plan_id AS id FROM order_packings p JOIN order_deliveries d ON p.order_delivery_id=d.id WHERE p.id=$1'
      const [parent] = await manager.query(sql, [id])
      if (!parent) throw new NotFoundException()
      const plan = await manager.findOneByOrFail(DeliveryDayPlansEntity, { id: parent.id })
      const day = await loadDay(manager, plan.delivery_date),
        before = structuredClone(day)
      const result = await work(day, manager)
      await saveDay(manager, plan.id, before, day)
      return result
    })
  }
}
