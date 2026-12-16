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
import { averageMetric, nextBusinessDays, ratioMetric, rollingStart } from './kpi'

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

  async dashboard(date: string, kpiMonth?: string) {
    const result = await this.summary(date, undefined, kpiMonth)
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

  private async summary(date: string, client?: EntityManager, requestedKpiMonth?: string) {
    const start = new Date(date + 'T00:00:00Z')
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(start.getTime()) ||
      start.toISOString().slice(0, 10) !== date
    )
      throw new BadRequestException('Invalid delivery date')

    const currentMonth = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit',
    }).format(new Date()).slice(0, 7)
    const kpiMonth = requestedKpiMonth ?? currentMonth
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(kpiMonth))
      throw new BadRequestException('Invalid KPI month; expected YYYY-MM')
    const kpiPeriodStart = `${kpiMonth}-01`
    const kpiPeriodEnd = `${kpiMonth}-${new Date(Date.UTC(Number(kpiMonth.slice(0, 4)), Number(kpiMonth.slice(5, 7)), 0)).toISOString().slice(8, 10)}`

    const volumeDates = nextBusinessDays(date)
    const volumes = volumeDates.map((day) => {
      return {
        delivery_date: day,
        label: day.slice(8) + '/' + day.slice(5, 7),
        total_deliveries: 0,
        total_meals: 0,
      }
    })
    const counts = new Map<string, number>()
    const records = await this.accounts.paidOrders(volumes[0].delivery_date, volumes[volumes.length - 1].delivery_date, client)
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
    const manager = client ?? this.db.source.manager
    const windowStart30 = rollingStart(date, 30)
    const windowStart90 = rollingStart(date, 90)
    const unitCostSql = `COALESCE(poi.unit_price, (
      SELECT latest_poi.unit_price
      FROM inventory_lots latest_lot
      JOIN purchase_order_items latest_poi ON latest_poi.id = latest_lot.purchase_order_item_id
      WHERE latest_lot.ingredient_id = il.ingredient_id AND latest_poi.unit_price IS NOT NULL
      ORDER BY latest_lot.received_at DESC, latest_lot.id DESC
      LIMIT 1
    ))`
    const [aovRows, foodRows, wasteRows, packingRows, deliveryRows, repeatRows, supportRows] = await Promise.all([
      manager.query(`WITH refunded AS (
          SELECT r.payment_id, SUM(r.amount)::numeric AS amount
          FROM refunds r WHERE r.status = 'SUCCEEDED' GROUP BY r.payment_id
        ), paid_orders AS (
          SELECT o.id, p.paid_at, p.amount - COALESCE(refunded.amount, 0) AS net_amount,
            p.amount, COALESCE(refunded.amount, 0) AS refunded_amount
          FROM orders o
          JOIN payments p ON p.order_id = o.id AND p.status = 'PAID'
          LEFT JOIN refunded ON refunded.payment_id = p.id
          WHERE o.status <> 'CANCELLED'
            AND p.paid_at >= (((($1::text || '-01 00:00:00')::timestamp - INTERVAL '1 month') AT TIME ZONE 'Asia/Ho_Chi_Minh'))
            AND p.paid_at < ((($1::text || '-01 00:00:00')::timestamp + INTERVAL '1 month') AT TIME ZONE 'Asia/Ho_Chi_Minh')
        )
        SELECT COALESCE(SUM(net_amount) FILTER (WHERE paid_at >= (($1::text || '-01 00:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')),0)::numeric AS numerator,
          COUNT(*) FILTER (WHERE paid_at >= (($1::text || '-01 00:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND refunded_amount < amount)::int AS denominator,
          COALESCE(SUM(net_amount) FILTER (WHERE paid_at < (($1::text || '-01 00:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')),0)::numeric AS base_numerator,
          COUNT(*) FILTER (WHERE paid_at < (($1::text || '-01 00:00:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND refunded_amount < amount)::int AS base_denominator
        FROM paid_orders WHERE refunded_amount < amount`, [kpiMonth]),
      manager.query(`WITH actual AS (
          SELECT COALESCE(SUM(bml.used_qty * ${unitCostSql}), 0)::numeric AS amount,
            COUNT(bml.id)::int AS row_count,
            COUNT(bml.id) FILTER (WHERE ${unitCostSql} IS NULL)::int AS missing_count
          FROM production_batches pb
          JOIN delivery_day_plans dp ON dp.id = pb.delivery_day_plan_id
          JOIN batch_material_lots bml ON bml.production_batch_id = pb.id
          JOIN inventory_lots il ON il.id = bml.inventory_lot_id
          LEFT JOIN purchase_order_items poi ON poi.id = il.purchase_order_item_id
          WHERE dp.delivery_date = $1
        ), planned AS (
          SELECT COALESCE(SUM(dpm.gross_qty * COALESCE(price.unit_price, latest.unit_price)), 0)::numeric AS amount,
            COUNT(dpm.id)::int AS row_count,
            COUNT(dpm.id) FILTER (WHERE COALESCE(price.unit_price, latest.unit_price) IS NULL)::int AS missing_count
          FROM delivery_day_plan_materials dpm
          JOIN delivery_day_plans dp ON dp.id = dpm.delivery_day_plan_id
          LEFT JOIN LATERAL (
            SELECT poi.unit_price FROM purchase_order_items poi
            JOIN inventory_lots il ON il.purchase_order_item_id = poi.id
            WHERE il.ingredient_id = dpm.ingredient_id AND poi.unit_price IS NOT NULL
            ORDER BY il.received_at DESC, il.id DESC LIMIT 1
          ) latest ON true
          LEFT JOIN LATERAL (
            SELECT poi.unit_price FROM purchase_order_items poi
            JOIN inventory_lots il ON il.purchase_order_item_id = poi.id
            WHERE il.ingredient_id = dpm.ingredient_id AND poi.unit_price IS NOT NULL
              AND EXISTS (SELECT 1 FROM purchase_orders po WHERE po.id = poi.purchase_order_id AND po.status IN ('PARTIALLY_RECEIVED','RECEIVED'))
            ORDER BY il.received_at DESC, il.id DESC LIMIT 1
          ) price ON true
          WHERE dp.delivery_date = $1
        )
        SELECT CASE WHEN actual.row_count > 0 AND actual.missing_count > 0 THEN NULL
            WHEN actual.row_count > 0 THEN actual.amount
            WHEN planned.row_count > 0 AND planned.missing_count > 0 THEN NULL
            WHEN planned.row_count > 0 THEN planned.amount ELSE NULL END AS cost_vnd,
          CASE WHEN actual.row_count > 0 AND actual.missing_count > 0 THEN 'MISSING_UNIT_COST'
            WHEN actual.row_count > 0 THEN 'ACTUAL'
            WHEN planned.row_count > 0 AND planned.missing_count > 0 THEN 'MISSING_UNIT_COST'
            WHEN planned.row_count > 0 THEN 'ESTIMATED' ELSE 'NO_DATA' END AS cost_source
        FROM actual CROSS JOIN planned`, [date]),
      manager.query(`SELECT
          COALESCE(SUM(CASE WHEN sm.reason IN ('DISCARD_EXPIRED','DISCARD_DAMAGED') THEN sm.qty * ${unitCostSql} ELSE 0 END),0)::numeric AS waste_value,
          COALESCE(SUM(sm.qty * ${unitCostSql}),0)::numeric AS input_value,
          COUNT(*) FILTER (WHERE ${unitCostSql} IS NULL)::int AS missing_cost_count
        FROM stock_movements sm
        JOIN inventory_lots il ON il.id = sm.inventory_lot_id
        LEFT JOIN purchase_order_items poi ON poi.id = il.purchase_order_item_id
        WHERE sm.reason IN ('ISSUE_TO_KITCHEN','DISCARD_EXPIRED','DISCARD_DAMAGED')
          AND sm.moved_at >= (($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
          AND sm.moved_at < ((($1::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))`, [date, windowStart30]),
      manager.query(`SELECT
          COUNT(DISTINCT d.id) FILTER (WHERE EXISTS (
            SELECT 1 FROM order_packings op JOIN order_packing_items opi ON opi.order_packing_id = op.id
            WHERE op.order_delivery_id = d.id AND opi.is_missing
          ) OR EXISTS (
            SELECT 1 FROM support_cases sc WHERE sc.order_delivery_id = d.id
              AND sc.case_type = 'COMPLAINT' AND sc.reason_code IN ('MISSING_ITEM','WRONG_ITEM')
              AND sc.status <> 'REJECTED'
          ))::int AS numerator,
          COUNT(DISTINCT d.id)::int AS denominator
        FROM order_deliveries d
        WHERE d.delivery_date = $1 AND d.status IN ('PACKED','OUT_FOR_DELIVERY','DELIVERED','FAILED')`, [date]),
      manager.query(`SELECT
          COUNT(DISTINCT d.id) FILTER (WHERE d.status = 'DELIVERED' AND EXISTS (
            SELECT 1 FROM shipments s JOIN shipment_events se ON se.shipment_id = s.id
            WHERE s.order_delivery_id = d.id AND s.is_active IS TRUE AND se.status = 'DELIVERED'
              AND (se.occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.delivery_date
              AND (se.occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::time BETWEEN TIME '06:00' AND TIME '08:00'
          ))::int AS numerator,
          COUNT(DISTINCT d.id)::int AS denominator
        FROM order_deliveries d
        WHERE d.delivery_date = $1 AND d.status IN ('DELIVERED','FAILED')`, [date]),
      manager.query(`WITH customer_orders AS (
          SELECT o.customer_profile_id, COUNT(DISTINCT o.id)::int AS paid_order_count
          FROM orders o JOIN payments p ON p.order_id = o.id AND p.status = 'PAID'
          WHERE o.status <> 'CANCELLED'
            AND o.placed_at >= (($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
            AND o.placed_at < ((($1::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
          GROUP BY o.customer_profile_id
        )
        SELECT COUNT(*) FILTER (WHERE paid_order_count >= 2)::int AS numerator,
          COUNT(*)::int AS denominator FROM customer_orders`, [date, windowStart90]),
      manager.query(`WITH cases AS (
          SELECT status, created_at, resolved_at
          FROM support_cases
          WHERE case_type = 'COMPLAINT'
            AND created_at >= (($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
            AND created_at < ((($1::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))
        ), due AS (
          SELECT *, (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS as_of
          FROM cases
        )
        SELECT COUNT(*) FILTER (WHERE status IN ('RESOLVED','REJECTED') AND resolved_at IS NOT NULL
              AND resolved_at - created_at <= INTERVAL '48 hours')::int AS numerator,
          COUNT(*) FILTER (WHERE (status IN ('RESOLVED','REJECTED') AND resolved_at IS NOT NULL)
              OR (status = 'OPEN' AND as_of - created_at > INTERVAL '48 hours'))::int AS denominator
        FROM due`, [date, windowStart30]),
    ])
    const aov = aovRows[0] ?? { numerator: 0, denominator: 0, base_numerator: 0, base_denominator: 0 }
    const food = foodRows[0] ?? { cost_vnd: null, cost_source: 'NO_DATA' }
    const waste = wasteRows[0] ?? { waste_value: 0, input_value: 0, missing_cost_count: 0 }
    const packing = packingRows[0] ?? { numerator: 0, denominator: 0 }
    const delivery = deliveryRows[0] ?? { numerator: 0, denominator: 0 }
    const repeat = repeatRows[0] ?? { numerator: 0, denominator: 0 }
    const support = supportRows[0] ?? { numerator: 0, denominator: 0 }
    // Shipping is removed directly from the date's displayed revenue.
    const shippingRevenue = records.reduce((sum, record) => sum + record.order_deliveries
      .filter((d) => d.delivery_date === date && d.status !== 'CANCELLED')
      .reduce((part, d) => part + d.delivery_fee, 0), 0)
    const foodSalesMetric = food.cost_vnd === null
      ? ratioMetric(0, 0)
      : ratioMetric(Number(food.cost_vnd), revenue - shippingRevenue)
    const wasteMetric = Number(waste.missing_cost_count) > 0
      ? ratioMetric(0, 0)
      : ratioMetric(Number(waste.waste_value), Number(waste.input_value))
    const packingMetric = ratioMetric(Number(packing.numerator), Number(packing.denominator))
    const deliveryMetric = ratioMetric(Number(delivery.numerator), Number(delivery.denominator))
    const repeatMetric = ratioMetric(Number(repeat.numerator), Number(repeat.denominator))
    const supportMetric = ratioMetric(Number(support.numerator), Number(support.denominator))
    const aovValue = averageMetric(Number(aov.numerator), Number(aov.denominator))
    const baseAovValue = averageMetric(Number(aov.base_numerator), Number(aov.base_denominator))
    const aovGrowthMetric = baseAovValue === null || aovValue === null
      ? ratioMetric(0, 0)
      : ratioMetric(aovValue - baseAovValue, baseAovValue)
    return {
      kpi_period: { start_date: kpiPeriodStart, end_date: kpiPeriodEnd, timezone: 'Asia/Ho_Chi_Minh' },
      kpi_status: {
        food_cost_pct: food.cost_source,
        material_waste_pct: Number(waste.missing_cost_count) > 0 ? 'MISSING_UNIT_COST' : 'ROLLING_30_DAYS',
        packing_error_pct: 'DAY',
        on_time_delivery_pct: 'DAY',
        reorder_rate_pct: 'ROLLING_90_DAYS',
        support_sla_48h_pct: 'ROLLING_30_DAYS',
        aov_vnd: 'PAID_AMOUNT_MINUS_SUCCEEDED_REFUNDS',
      },
      kpi_metrics: {
        aov_vnd: {
          numerator: Number(aov.numerator),
          denominator: Number(aov.denominator),
          value: aovValue,
          base_numerator: Number(aov.base_numerator),
          base_denominator: Number(aov.base_denominator),
          base_value: baseAovValue,
        },
        aov_growth_pct: aovGrowthMetric,
        food_cost_pct: { ...foodSalesMetric, cost_vnd: food.cost_vnd === null ? null : Number(food.cost_vnd), cost_source: food.cost_source },
        material_waste_pct: wasteMetric,
        packing_error_pct: packingMetric,
        on_time_delivery_pct: deliveryMetric,
        reorder_rate_pct: repeatMetric,
        support_sla_48h_pct: supportMetric,
      },
      kpi: {
        delivery_date: date,
        plan_status: 'OPEN',
        total_orders: total,
        total_revenue_vnd: revenue,
        aov_vnd: aovValue,
        food_cost_pct: foodSalesMetric.rate_pct,
        material_waste_pct: wasteMetric.rate_pct,
        packing_error_pct: packingMetric.rate_pct,
        on_time_delivery_pct: deliveryMetric.rate_pct,
        reorder_rate_pct: repeatMetric.rate_pct,
        support_sla_48h_pct: supportMetric.rate_pct,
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
