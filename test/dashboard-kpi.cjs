const test = require('node:test')
const assert = require('node:assert/strict')
const { averageMetric, nextBusinessDays, ratioMetric, rollingStart } = require('../dist/dashboard/kpi')
const { DashboardService } = require('../dist/dashboard/dashboard.service')

test('ratio metrics retain full precision and return null for a zero denominator', () => {
  assert.deepEqual(ratioMetric(1, 3), {
    numerator: 1,
    denominator: 3,
    rate_pct: (1 / 3) * 100,
  })
  assert.deepEqual(ratioMetric(0, 0), { numerator: 0, denominator: 0, rate_pct: null })
  assert.equal(ratioMetric(1, -1).rate_pct, null)
})

test('average metrics return null without eligible orders and do not round', () => {
  assert.equal(averageMetric(1, 3), 1 / 3)
  assert.equal(averageMetric(0, 0), null)
})

test('five day delivery chart skips weekends and includes the selected business day', () => {
  assert.deepEqual(nextBusinessDays('2026-12-16'), [
    '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22',
  ])
  assert.deepEqual(nextBusinessDays('2026-12-19'), [
    '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25',
  ])
})

test('rolling windows include the anchor day', () => {
  assert.equal(rollingStart('2026-12-16', 7), '2026-12-10')
  assert.equal(rollingStart('2026-12-16', 30), '2026-11-17')
  assert.equal(rollingStart('2026-12-16', 90), '2026-09-18')
})

test('dashboard uses distinct metric numerators and denominators and anchors rolling windows on X', async () => {
  const date = '2026-12-16'
  const calls = []
  const manager = {
    find: async () => [],
    findOneBy: async () => null,
    query: async (sql, params) => {
      calls.push({ sql, params })
      if (sql.includes('paid_orders AS')) return [{ numerator: '900000', denominator: 2, base_numerator: '600000', base_denominator: 2 }]
      if (sql.includes('WITH actual AS')) return [{ cost_vnd: '70000', cost_source: 'ACTUAL' }]
      if (sql.includes('waste_value')) return [{ waste_value: '3000', input_value: '100000', missing_cost_count: 0 }]
      if (sql.includes('order_packings')) return [{ numerator: 1, denominator: 100 }]
      if (sql.includes('shipment_events')) return [{ numerator: 95, denominator: 100 }]
      if (sql.includes('customer_orders')) return [{ numerator: 40, denominator: 100 }]
      if (sql.includes('WITH cases')) return [{ numerator: 9, denominator: 10 }]
      throw new Error(`Unexpected KPI query: ${sql}`)
    },
  }
  const order = {
    package_id: 'package',
    package_price: 100000,
    order_deliveries: [{ delivery_date: date, day_sequence: 1, status: 'DELIVERED', delivery_fee: 10000 }],
    order_items: [],
  }
  const service = new DashboardService(
    { paidOrders: async () => [{ order, order_deliveries: order.order_deliveries, order_items: order.order_items }] },
    { source: { manager } },
  )

  const result = await service.dashboard(date, '2026-12')
  assert.equal(result.kpi.aov_vnd, 450000)
  assert.equal(result.kpi_metrics.aov_growth_pct.rate_pct, 50)
  assert.equal(result.kpi.food_cost_pct, 70)
  assert.equal(result.kpi.material_waste_pct, 3)
  assert.equal(result.kpi.packing_error_pct, 1)
  assert.equal(result.kpi.on_time_delivery_pct, 95)
  assert.equal(result.kpi.reorder_rate_pct, 40)
  assert.equal(result.kpi.support_sla_48h_pct, 90)
  assert.deepEqual(result.kpi_metrics.packing_error_pct, { numerator: 1, denominator: 100, rate_pct: 1 })
  assert.deepEqual(result.daily_volumes.map(row => row.delivery_date), nextBusinessDays(date))
  assert.deepEqual(result.kpi_period, {
    start_date: '2026-12-01', end_date: '2026-12-31', timezone: 'Asia/Ho_Chi_Minh',
  })
  assert.ok(calls.some(call => call.sql.includes('paid_orders AS') && call.params[0] === '2026-12'))
  assert.ok(calls.some(call => call.sql.includes('ISSUE_TO_KITCHEN') && call.params[1] === '2026-11-17'))
  assert.ok(calls.some(call => call.sql.includes('paid_order_count') && call.params[1] === '2026-09-18'))
  assert.ok(calls.some(call => call.sql.includes('resolved_at') && call.params[1] === '2026-11-17'))
})
