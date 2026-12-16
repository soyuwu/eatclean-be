import { DeliveryDayPlansEntity } from '../database/dashboard.entities'
import { BadRequestException, Injectable } from '@nestjs/common'
import type { EntityManager } from 'typeorm'
import { AccountRepository } from '../account/account.repository'
import { lockPlan, materialsFor } from './planning'
import type { PlanningBomResponse } from './planning-types'
import { PackagesEntity } from '../database/catalog.entities'
import { reserveIncoming } from '../inventory/allocations'
import type { MealSlot } from '../catalog/types'
import { DatabaseService } from '../database.service'
import { planningInputs, lockedPlan, type PlanningInputs } from './planning.repository'
import { emptyDay, saveDay } from '../fulfillment/production.repository'
import { saveInventory } from '../inventory/inventory.repository'

interface DishPortion {
  dish_id: string
  dish_name: string
  meal_slot: MealSlot
  portion_factor: number
  planned_portions: number
  batch_status: 'PLANNED'
}

const stages = {
  SCHEDULED: 'Đã lên lịch',
  PLANNED: 'Đã lập kế hoạch',
  IN_PRODUCTION: 'Đang chế biến',
  PACKED: 'Đã đóng gói',
  OUT_FOR_DELIVERY: 'Đang giao',
  DELIVERED: 'Đã giao',
  FAILED: 'Giao thất bại',
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly db: DatabaseService,
  ) {}

  async dashboard(date: string) {
    const result = await this.summary(date)
    result.kpi.plan_status =
      (await this.db.source.manager.findOneBy(DeliveryDayPlansEntity, { delivery_date: date }))?.status ??
      'OPEN'
    return result
  }

  async planning(date: string) {
    return this.db.source.transaction('REPEATABLE READ', async (manager) =>
      this.planFor(date, await planningInputs(manager), manager),
    )
  }

  async cutoff(date: string) {
    if ([0, 6].includes(new Date(date).getUTCDay())) throw new BadRequestException('Weekend delivery date')
    return this.db.operationsTransaction(async (client) => {
      const state = await planningInputs(client)
      const result = await this.planFor(date, state, client)
      if (result.plan.status !== 'OPEN')
        return { plan: result.plan, idempotent_skipped: true, message: 'Kế hoạch giao hàng đã được chốt trước đó.' }
      if (!result.plan.total_deliveries) throw new BadRequestException('No paid deliveries to plan')
      const before = structuredClone(state.inventory)
      const day = await lockPlan(result, state, client, this.accounts)
      await client.insert('delivery_day_plans', result.plan)
      if (result.materials.length) await client.insert('delivery_day_plan_materials', result.materials)
      await saveInventory(client, before, state.inventory, result.plan.id)
      await reserveIncoming(client, result, state.inventory, state.claimed)
      await saveDay(client, result.plan.id, emptyDay(date), day)
      return { plan: result.plan, idempotent_skipped: false, message: 'Đã chốt kế hoạch giao hàng.' }
    })
  }

  private async planFor(
    date: string,
    state: PlanningInputs,
    client: EntityManager,
  ): Promise<PlanningBomResponse> {
    const summary = await this.summary(date, client)
    const persisted = await lockedPlan(client, date, state)
    if (persisted) return persisted
    const id = 'plan-' + date
    const cutoffDay = new Date(Date.parse(date) - 3 * 86400000).toISOString().slice(0, 10)
    const batches = summary.dish_portions.map((p) => ({
      id: [id, p.dish_id, p.meal_slot, p.portion_factor].join('-'),
      delivery_day_plan_id: id,
      dish_id: p.dish_id,
      dish_name: p.dish_name,
      meal_slot: p.meal_slot,
      portion_factor: p.portion_factor,
      planned_portions: p.planned_portions,
      status: p.batch_status,
    }))
    const missing = new Map<string, { dish_id: string; dish_name: string; affected_portions: number }>()
    for (const batch of batches) {
      if (state.recipes[batch.dish_id]?.length) continue
      const dish = missing.get(batch.dish_id) ?? {
        dish_id: batch.dish_id,
        dish_name: batch.dish_name,
        affected_portions: 0,
      }
      dish.affected_portions += batch.planned_portions
      missing.set(dish.dish_id, dish)
    }
    const result: PlanningBomResponse = {
      bom_waste_pct: Number(state.catalog.system_settings.find((s) => s.setting_key === 'BOM_WASTE_PCT')?.setting_value ?? 0),
      plan: {
        id,
        delivery_date: date,
        cutoff_at:
          cutoffDay +
          'T' +
          (state.catalog?.system_settings.find((s) => s.setting_key === 'CUTOFF_TIME')?.setting_value ??
            '23:59') +
          ':00+07:00',
        total_deliveries: summary.kpi.total_orders,
        total_meals: batches.reduce((n, b) => n + b.planned_portions, 0),
        status: 'OPEN',
        locked_at: null,
      },
      batches,
      missing_recipe_dishes: [...missing.values()],
      materials: [],
      draft_purchase_orders: [],
      shipment_booked_count: 0,
    }
    result.materials = materialsFor(result, state)
    return result
  }

  private async summary(date: string, client?: EntityManager) {
    const start = new Date(date + 'T00:00:00Z')
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(start.getTime()) ||
      start.toISOString().slice(0, 10) !== date
    )
      throw new BadRequestException('Invalid delivery date')

    const volumes = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start.getTime() + (i - 3) * 86400000).toISOString().slice(0, 10)
      return {
        delivery_date: day,
        label: day.slice(8) + '/' + day.slice(5, 7),
        total_deliveries: 0,
        total_meals: 0,
      }
    })
    const counts = new Map<string, number>()
    const records = await this.accounts.paidOrders(volumes[0].delivery_date, volumes[6].delivery_date, client)
    const packages = await (client ?? this.db.source.manager).find(PackagesEntity, {
      select: { id: true, portion_factor: true },
    })
    const portions = new Map<string, DishPortion>()
    let total = 0
    let revenue = 0
    for (const record of records) {
      for (const delivery of record.order_deliveries) {
        const volume = volumes.find((v) => v.delivery_date === delivery.delivery_date)
        if (!volume || delivery.status === 'CANCELLED') continue
        volume.total_deliveries++
        const items = record.order_items.filter((i) => i.day_sequence === delivery.day_sequence)
        volume.total_meals += items.filter((i) => i.item_type === 'DISH').reduce((n, i) => n + i.quantity, 0)
        if (delivery.delivery_date !== date) continue
        const factor = packages.find((pkg) => pkg.id === record.order.package_id)?.portion_factor ?? 1
        for (const item of items) {
          if (item.item_type !== 'DISH' || !item.dish_id) continue
          const key = JSON.stringify([item.dish_id, item.meal_slot, factor])
          const portion = portions.get(key) ?? {
            dish_id: item.dish_id,
            dish_name: item.dish_name ?? item.dish_id,
            meal_slot: item.meal_slot,
            portion_factor: factor,
            planned_portions: 0,
            batch_status: 'PLANNED',
          }
          portion.planned_portions += item.quantity
          portions.set(key, portion)
        }
        total++
        counts.set(delivery.status, (counts.get(delivery.status) ?? 0) + 1)
        revenue +=
          record.order.package_price / record.order_deliveries.length +
          delivery.delivery_fee +
          items.filter((i) => i.item_type === 'ADDON').reduce((n, i) => n + i.quantity * i.unit_price, 0)
      }
    }
    return {
      kpi_status: Object.fromEntries([
        'food_cost_pct', 'material_waste_pct', 'packing_error_pct',
        'on_time_delivery_pct', 'reorder_rate_pct', 'support_sla_48h_pct',
      ].map((key) => [key, 'NOT_IMPLEMENTED'])),
      kpi: {
        delivery_date: date,
        plan_status: 'OPEN',
        total_orders: total,
        total_revenue_vnd: Math.round(revenue),
        aov_vnd: total ? Math.round(revenue / total) : 0,
        food_cost_pct: null,
        material_waste_pct: null,
        packing_error_pct: null,
        on_time_delivery_pct: null,
        reorder_rate_pct: null,
        support_sla_48h_pct: null,
      },
      daily_volumes: volumes,
      pipeline_stages: Object.entries(stages).map(([status, label]) => ({
        status,
        label,
        count: counts.get(status) ?? 0,
        total,
      })),
      dish_portions: Array.from(portions.values()),
      material_shortages: [],
      action_items: [],
    }
  }
}
