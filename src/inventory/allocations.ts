import { ConflictException } from '@nestjs/common'
import type { EntityManager } from 'typeorm'
import { randomUUID } from 'node:crypto'
import type { InventoryLot, ProcurementInventoryData } from './inventory-types'
import type { PlanningBomResponse } from '../dashboard/planning-types'
import { IncomingStockAllocationEntity } from '../database/incoming-allocation.entity'

export async function outstandingByItem(manager: EntityManager) {
  const totals = new Map<string, number>()
  for (const row of await manager.find(IncomingStockAllocationEntity)) {
    totals.set(
      row.purchase_order_item_id,
      (totals.get(row.purchase_order_item_id) ?? 0) + row.outstanding_qty,
    )
  }
  return totals
}

export function incomingSupply(
  inventory: ProcurementInventoryData,
  claimed: Map<string, number>,
  ingredient: string,
  date: string,
) {
  return inventory.purchase_orders
    .filter(
      (p) => p.expected_date && p.expected_date <= date && ['SENT', 'PARTIALLY_RECEIVED'].includes(p.status),
    )
    .sort((a, b) => a.expected_date!.localeCompare(b.expected_date!) || a.id.localeCompare(b.id))
    .flatMap((p) => p.items)
    .filter((i) => i.ingredient_id === ingredient)
    .map((i) => ({
      id: i.id,
      available: Number((i.ordered_qty - i.received_qty_total - (claimed.get(i.id) ?? 0)).toFixed(3)),
    }))
    .filter((i) => i.available > 0)
}

export async function reserveIncoming(
  manager: EntityManager,
  result: PlanningBomResponse,
  inventory: ProcurementInventoryData,
  claimed: Map<string, number>,
) {
  const plan = result.plan
  const add = (item: string, qty: number) =>
    manager.insert(IncomingStockAllocationEntity, {
      id: randomUUID(),
      delivery_day_plan_id: plan.id,
      purchase_order_item_id: item,
      outstanding_qty: qty,
    })
  for (const m of result.materials) {
    let need = Number((m.gross_qty - m.available_stock_qty).toFixed(3))
    for (const item of incomingSupply(inventory, claimed, m.ingredient_id, plan.delivery_date)) {
      if (need <= 0) break
      const qty = Math.min(need, item.available)
      await add(item.id, qty)
      need = Number((need - qty).toFixed(3))
    }
  }
  // New draft lines already belong to this plan when they are later sent.
  for (const po of inventory.purchase_orders.filter((p) => p.delivery_day_plan_id === plan.id)) {
    for (const item of po.items) await add(item.id, item.ordered_qty)
  }
}

export async function allocateReceipt(manager: EntityManager, lot: InventoryLot, received: number) {
  const allocations = await manager.query(
    `SELECT a.id,a.delivery_day_plan_id,a.outstanding_qty,p.delivery_date::text
    FROM incoming_stock_allocations a JOIN delivery_day_plans p ON p.id=a.delivery_day_plan_id
    WHERE a.purchase_order_item_id=$1 AND a.outstanding_qty>0 ORDER BY p.delivery_date,a.id`,
    [lot.purchase_order_item_id],
  )
  let remaining = received
  for (const row of allocations) {
    if (row.delivery_date > lot.expiry_date || remaining <= 0) continue
    const qty = Math.min(remaining, Number(row.outstanding_qty))
    await manager.query(
      `INSERT INTO stock_reservations (id,delivery_day_plan_id,inventory_lot_id,reserved_qty)
      VALUES ($1,$2,$3,$4) ON CONFLICT (delivery_day_plan_id,inventory_lot_id) DO UPDATE
      SET reserved_qty=stock_reservations.reserved_qty+excluded.reserved_qty,released_at=NULL`,
      [randomUUID(), row.delivery_day_plan_id, lot.id, qty],
    )
    await manager.decrement(IncomingStockAllocationEntity, { id: row.id }, 'outstanding_qty', qty)
    remaining = Number((remaining - qty).toFixed(3))
  }
  const [balance] = await manager.query(
    `SELECT i.ordered_qty - coalesce((SELECT sum(received_qty) FROM inventory_lots
    WHERE purchase_order_item_id=i.id),0) >= coalesce((SELECT sum(outstanding_qty) FROM incoming_stock_allocations
    WHERE purchase_order_item_id=i.id),0) AS sufficient FROM purchase_order_items i WHERE i.id=$1`,
    [lot.purchase_order_item_id],
  )
  if (!balance?.sufficient) throw new ConflictException('Lot expiry cannot cover the allocated delivery date')
}
