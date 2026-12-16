import { outstandingByItem } from '../inventory/allocations'
import { EntityManager } from 'typeorm'
import { loadCatalog } from '../catalog/catalog.repository'
import { loadInventory } from '../inventory/inventory.repository'
import { rows } from '../database/rows'
import type { PlanningBomResponse } from './planning-types'
import { purchaseOrderPricing } from '../inventory/pricing'

export async function planningInputs(manager: EntityManager) {
  const catalog = await loadCatalog(manager)
  return {
    catalog,
    claimed: await outstandingByItem(manager),
    inventory: await loadInventory(manager),
    recipes: Object.fromEntries(catalog.dishes.map((d) => [d.id, d.recipe_items])),
  }
}
export type PlanningInputs = Awaited<ReturnType<typeof planningInputs>>

export async function lockedPlan(
  manager: EntityManager,
  date: string,
  inputs: PlanningInputs,
): Promise<PlanningBomResponse | undefined> {
  const [plan] = await rows(manager, 'delivery_day_plans', { where: { delivery_date: date } })
  if (!plan) return
  const where = { delivery_day_plan_id: plan.id }
  const batches = await rows(manager, 'production_batches', { where, order: { id: 'ASC' } })
  const materials = await rows(manager, 'delivery_day_plan_materials', { where })
  const ingredients = await rows(manager, 'ingredients')
  return {
    plan,
    bom_waste_pct: materials.length ? Math.round((1 - materials[0].yield_rate) * 10000) / 100 : 0,
    batches: batches.map((b) => ({
      id: b.id,
      delivery_day_plan_id: plan.id,
      dish_id: b.dish_id,
      dish_name: b.dish_name,
      meal_slot: b.meal_slot,
      portion_factor: b.portion_factor,
      planned_portions: b.planned_portions,
      status: b.status,
    })),
    materials: materials.map((m) => {
      const i = ingredients.find((i) => i.id === m.ingredient_id)!
      return { ...m, category: i.category, ingredient_name: i.name, unit: i.unit }
    }),
    missing_recipe_dishes: [],
    shipment_booked_count: plan.total_deliveries,
    draft_purchase_orders: inputs.inventory.purchase_orders
      .filter((p) => p.delivery_day_plan_id === plan.id && p.po_code === 'PO-' + date)
      .map((p) => ({
        id: p.id,
        po_code: p.po_code,
        supplier_name: p.supplier_name,
        delivery_day_plan_id: plan.id,
        po_type: p.po_type,
        status: p.status,
        expected_date: p.expected_date,
        item_count: p.items.length,
        ...purchaseOrderPricing(p),
      })),
  } as unknown as PlanningBomResponse
}
