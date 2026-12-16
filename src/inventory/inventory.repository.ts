import { allocateReceipt } from './allocations'
import { ProductionBatchesEntity } from '../database/fulfillment.entities'
import { IngredientsEntity } from '../database/inventory.entities'
import { Injectable, ConflictException } from '@nestjs/common'
import { EntityManager } from 'typeorm'
import { DatabaseService } from '../database.service'
import { rows, omit, writeChanges } from '../database/rows'
import type { ProcurementInventoryData } from './inventory-types'
import { purchaseOrderPricing } from './pricing'

export async function loadInventory(manager: EntityManager): Promise<ProcurementInventoryData> {
  const suppliers = await rows(manager, 'suppliers')
  const ingredients = await rows(manager, 'ingredients')
  const orders = await rows(manager, 'purchase_orders')
  const items = await rows(manager, 'purchase_order_items')
  const lots = await rows(manager, 'inventory_lots', { order: { received_at: 'ASC', id: 'ASC' } })
  const reservations = await rows(manager, 'stock_reservations')
  const movements = await rows(manager, 'stock_movements', { order: { moved_at: 'DESC', id: 'ASC' } })
  function ingredientInfo(id: string) {
    const i = ingredients.find((i) => i.id === id)!
    return { ingredient_name: i.name, unit: i.unit }
  }
  const result = {
    suppliers: suppliers.map((s) => omit(s, 'is_paused')),
    paused_supplier_ids: suppliers.filter((s) => s.is_paused).map((s) => s.id),
    purchase_orders: orders.map((po) => {
      const supplier = suppliers.find((s) => s.id === po.supplier_id)!
      return {
        ...po,
        supplier_name: supplier.name,
        supplier_email: supplier.email,
        items: items
          .filter((i) => i.purchase_order_id === po.id)
          .map((i) => ({
            ...i,
            ...ingredientInfo(i.ingredient_id),
            received_qty_total: Number(
              lots
                .filter((l) => l.purchase_order_item_id === i.id)
                .reduce((n, l) => n + l.received_qty, 0)
                .toFixed(3),
            ),
          })),
      }
    }),
    inventory_lots: lots.map((l) => ({
      ...l,
      ...ingredientInfo(l.ingredient_id),
      reserved_qty: Number(
        reservations
          .filter((r) => r.inventory_lot_id === l.id && !r.released_at)
          .reduce((n, r) => n + r.reserved_qty, 0)
          .toFixed(3),
      ),
    })),
    stock_movements: movements.map((m) => {
      const lot = lots.find((l) => l.id === m.inventory_lot_id)!
      return { ...m, lot_code: lot.lot_code, ...ingredientInfo(lot.ingredient_id) }
    }),
  } as ProcurementInventoryData
  result.purchase_orders = result.purchase_orders.map((po) => ({ ...po, ...purchaseOrderPricing(po) }))
  return result
}

function inventoryRows(data: ProcurementInventoryData) {
  return {
    suppliers: data.suppliers.map((s) => ({
      ...s,
      is_paused: data.paused_supplier_ids?.includes(s.id) ?? false,
    })),
    purchase_orders: data.purchase_orders,
    purchase_order_items: data.purchase_orders.flatMap((p) => p.items),
    inventory_lots: data.inventory_lots,
    stock_movements: data.stock_movements,
  }
}

export async function saveInventory(
  manager: EntityManager,
  before: ProcurementInventoryData,
  after: ProcurementInventoryData,
  planId?: string,
) {
  const previous = inventoryRows(before),
    next = inventoryRows(after)
  const existingIds = new Set(previous.purchase_order_items.map((i) => i.id))
  for (const item of next.purchase_order_items.filter((i) => !existingIds.has(i.id))) {
    let ingredient = await manager.findOneBy(IngredientsEntity, { id: item.ingredient_id })
    if (!ingredient) ingredient = await manager.findOneBy(IngredientsEntity, { name: item.ingredient_name })
    if (ingredient) {
      if (ingredient.unit !== item.unit) throw new ConflictException('Ingredient unit mismatch')
      item.ingredient_id = ingredient.id
    } else
      await manager.insert('ingredients', {
        id: item.ingredient_id,
        name: item.ingredient_name,
        unit: item.unit,
      })
  }
  for (const table of Object.keys(next) as (keyof typeof next)[])
    await writeChanges(manager, table, previous[table], next[table])
  for (const lot of after.inventory_lots) {
    const oldLot = before.inventory_lots.find((l) => l.id === lot.id)
    const received = Number((lot.received_qty - (oldLot?.received_qty ?? 0)).toFixed(3))
    if (received > 0 && lot.purchase_order_item_id) await allocateReceipt(manager, lot, received)
    const old = oldLot?.reserved_qty ?? 0
    const change = Number((lot.reserved_qty - old).toFixed(3))
    if (change > 0 && planId)
      await manager.insert('stock_reservations', {
        id: planId + '-' + lot.id,
        delivery_day_plan_id: planId,
        inventory_lot_id: lot.id,
        reserved_qty: change,
      })
    if (change < 0) {
      let release = -change
      const reservations = await rows(manager, 'stock_reservations', {
        where: { inventory_lot_id: lot.id },
        order: { delivery_day_plan_id: 'ASC' },
      })
      reservations.sort(
        (a, b) => Number(b.delivery_day_plan_id === planId) - Number(a.delivery_day_plan_id === planId),
      )
      for (const r of reservations) {
        if (r.released_at || release <= 0) continue
        const used = Math.min(release, r.reserved_qty)
        const remaining = Number((r.reserved_qty - used).toFixed(3))
        await manager.update('stock_reservations', r.id, {
          reserved_qty: remaining,
          released_at: remaining ? null : new Date().toISOString(),
        })
        release = Number((release - used).toFixed(3))
      }
    }
  }
}

@Injectable()
export class InventoryRepository {
  constructor(private readonly db: DatabaseService) {}
  read() {
    return this.db.source.transaction('REPEATABLE READ', loadInventory)
  }
  edit<T>(action: (inventory: ProcurementInventoryData, manager: EntityManager) => Promise<T> | T) {
    return this.db.operationsTransaction(async (manager) => {
      const inventory = await loadInventory(manager),
        before = structuredClone(inventory)
      const result = await action(inventory, manager)
      const issue = inventory.stock_movements.find(
        (m) => m.reason === 'ISSUE_TO_KITCHEN' && !before.stock_movements.some((old) => old.id === m.id),
      )
      const batch = issue?.production_batch_id
        ? await manager.findOneBy(ProductionBatchesEntity, { id: issue.production_batch_id })
        : null
      await saveInventory(manager, before, inventory, batch?.delivery_day_plan_id)
      return result
    })
  }
}
