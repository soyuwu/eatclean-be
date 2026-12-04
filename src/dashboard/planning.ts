import { ConflictException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { AccountRepository } from '../account/account.repository'
import { CATALOG_DISHES, CATALOG_ZONES } from '../catalog/seed'
import type { Operations } from '../operations/operations.repository'
import type { DeliveryDayPlanMaterial, PlanningBomResponse } from './planning-types'
import type { ProductionPackingData } from '../fulfillment/production-types'

export function materialsFor(plan: PlanningBomResponse, state: Operations) {
  const materials = new Map<string, DeliveryDayPlanMaterial>()
  for (const b of plan.batches) {
    for (const line of state.recipes[b.dish_id] ?? []) {
      const m = materials.get(line.ingredient_id) ?? {
        ...line,
        id: plan.plan.id + '-' + line.ingredient_id,
        delivery_day_plan_id: plan.plan.id,
        category: 'FRESH' as const,
        yield_rate: 1,
        net_qty: 0,
        gross_qty: 0,
        available_stock_qty: 0,
        incoming_qty: 0,
        to_buy_qty: 0,
      }
      m.net_qty += line.qty_per_portion * b.portion_factor * b.planned_portions
      materials.set(line.ingredient_id, m)
    }
  }
  for (const m of materials.values()) {
    const waste = Number(
      state.catalog?.system_settings.find((setting) => setting.setting_key === 'BOM_WASTE_PCT')
        ?.setting_value ?? 0,
    )
    m.yield_rate = 1 - waste / 100
    m.gross_qty = Math.ceil((m.net_qty / m.yield_rate) * 1000) / 1000
    m.available_stock_qty = state.inventory.inventory_lots
      .filter((l) => l.ingredient_id === m.ingredient_id && l.expiry_date >= plan.plan.delivery_date)
      .reduce((n, l) => n + l.quantity_on_hand - l.reserved_qty, 0)
    m.incoming_qty = state.inventory.purchase_orders
      .filter(
        (p) =>
          p.expected_date &&
          p.expected_date <= plan.plan.delivery_date &&
          ['SENT', 'PARTIALLY_RECEIVED'].includes(p.status),
      )
      .flatMap((p) => p.items)
      .filter((i) => i.ingredient_id === m.ingredient_id)
      .reduce((n, i) => n + i.ordered_qty - i.received_qty_total, 0)
    m.to_buy_qty = Math.max(
      0,
      Math.ceil((m.gross_qty - m.available_stock_qty - m.incoming_qty) * 1000) / 1000,
    )
  }
  return [...materials.values()]
}

export async function lockPlan(
  result: PlanningBomResponse,
  state: Operations,
  client: PoolClient,
  accounts: AccountRepository,
) {
  const { plan } = result
  if (result.missing_recipe_dishes.length) throw new ConflictException('Thiếu công thức định lượng.')
  for (const m of result.materials) {
    let qty = m.gross_qty
    const lots = state.inventory.inventory_lots
      .filter((l) => l.ingredient_id === m.ingredient_id && l.expiry_date >= plan.delivery_date)
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
    for (const l of lots) {
      const reserved = Math.min(qty, l.quantity_on_hand - l.reserved_qty)
      l.reserved_qty += reserved
      qty -= reserved
    }
  }
  const needed = result.materials.filter((m) => m.to_buy_qty > 0)
  if (needed.length) {
    const supplier = state.inventory.suppliers.find(
      (s) => !state.inventory.paused_supplier_ids?.includes(s.id),
    )
    if (!supplier) throw new ConflictException('Cần nhà cung cấp đang hoạt động để tạo PO nháp.')
    const id = randomUUID(),
      code = 'PO-' + plan.delivery_date
    state.inventory.purchase_orders.push({
      id,
      po_code: code,
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      supplier_email: supplier.email,
      delivery_day_plan_id: plan.id,
      approved_by_user_id: null,
      po_type: 'FRESH',
      status: 'DRAFT',
      expected_date: plan.delivery_date,
      sent_at: null,
      shortage_resolution: null,
      items: needed.map((m) => ({
        id: randomUUID(),
        purchase_order_id: id,
        ingredient_id: m.ingredient_id,
        ingredient_name: m.ingredient_name,
        unit: m.unit,
        ordered_qty: m.to_buy_qty,
        received_qty_total: 0,
        unit_price: null,
        default_lot_code: code + '-' + m.ingredient_id,
        default_expiry_date: plan.delivery_date,
      })),
    })
    result.draft_purchase_orders.push({
      id,
      po_code: code,
      supplier_name: supplier.name,
      delivery_day_plan_id: plan.id,
      po_type: 'FRESH',
      status: 'DRAFT',
      expected_date: plan.delivery_date,
      item_count: needed.length,
      estimated_total_vnd: 0,
    })
  }
  const prod: ProductionPackingData = {
    delivery_date: plan.delivery_date,
    packings: [],
    cold_storage_slots: [],
    batches: result.batches.map((b) => {
      const dish = (state.catalog?.dishes ?? CATALOG_DISHES).find((d) => d.id === b.dish_id)
      return {
        ...b,
        delivery_date: plan.delivery_date,
        kcal: dish?.kcal ?? 0,
        protein_g: dish?.protein_g ?? 0,
        carb_g: dish?.carb_g ?? 0,
        fat_g: dish?.fat_g ?? 0,
        shelf_life_days: dish?.shelf_life_days ?? 1,
        status: 'PLANNED',
        core_temp_c: null,
        qc_note: null,
        cooked_at: null,
        expiry_date: null,
        material_lots: [],
      }
    }),
  }
  const dispatch = (state.dispatch[plan.delivery_date] = [] as Operations['dispatch'][string])
  const rows = await accounts.lockWithOrders(client)
  for (const account of rows) {
    let changed = false
    for (const r of account.state.orders ?? []) {
      if (r.payment.status !== 'PAID' || r.order.status === 'CANCELLED') continue
      for (const d of r.order_deliveries) {
        if (d.delivery_date !== plan.delivery_date || d.status !== 'SCHEDULED') continue
        d.status = 'PLANNED'
        d.delivery_day_plan_id = plan.id
        changed = true
        const zone = CATALOG_ZONES.find((z) => z.id === r.order.delivery_zone_id)
        const tracking = 'SIM-' + randomUUID()
        const shared = {
          order_delivery_id: d.id,
          delivery_code: d.delivery_code,
          order_code: r.order.order_code,
          delivery_date: d.delivery_date,
          ship_to_name: r.order.ship_to_name,
          ship_to_phone: r.order.ship_to_phone,
          ship_to_address: r.order.ship_to_address,
          zone_name: zone?.name ?? '',
          delivery_status: d.status,
          tracking_code: tracking,
        }
        dispatch.push({
          ...shared,
          delivery_zone_id: r.order.delivery_zone_id,
          cold_storage_slot_code: null,
          shipment_id: randomUUID(),
          carrier_code: null,
          carrier_name: 'Mô phỏng nội bộ',
          shipment_status: 'BOOKED',
          rebooked_from_tracking_code: null,
          api_retry_count: 0,
          api_last_error: null,
          events: [],
        })
        prod.packings.push({
          ...shared,
          id: d.id,
          day_sequence: d.day_sequence,
          packed_by_user_id: null,
          cold_storage_slot_id: null,
          packed_at: null,
          items: r.order_items
            .filter((i) => i.day_sequence === d.day_sequence)
            .map((i) => ({
              id: i.id,
              order_packing_id: d.id,
              order_item_id: i.id,
              meal_slot: i.meal_slot,
              dish_name: i.dish_name ?? i.add_on_name ?? '',
              is_checked: false,
              is_missing: false,
            })),
        })
        let slot = prod.cold_storage_slots.find((s) => s.delivery_zone_id === r.order.delivery_zone_id)
        if (!slot) {
          slot = {
            id: randomUUID(),
            code: 'K-' + (prod.cold_storage_slots.length + 1),
            delivery_zone_id: r.order.delivery_zone_id,
            zone_name: shared.zone_name,
            capacity_bags: 0,
            used_bags: 0,
          }
          prod.cold_storage_slots.push(slot)
        }
        slot.capacity_bags++
      }
    }
    if (changed) await accounts.save(client, account.id, account.state)
  }
  if (dispatch.length !== plan.total_deliveries)
    throw new ConflictException('Nhu cầu đã thay đổi. Vui lòng tải lại.')
  state.production[plan.delivery_date] = prod
  result.shipment_booked_count = dispatch.length
  plan.status = 'LOCKED'
  plan.locked_at = new Date().toISOString()
  state.plans[plan.delivery_date] = result
}
