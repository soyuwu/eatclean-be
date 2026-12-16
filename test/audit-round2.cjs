// Regression tests converted from the Round 2 audit observations.
// Run after npm.cmd run build: node --test test/audit-round2.cjs
// Real guards/services; in-memory repository doubles; no PostgreSQL or external calls.
require('reflect-metadata')
const test = require('node:test')
const assert = require('node:assert/strict')
const { Reflector } = require('@nestjs/core')
const { RolesGuard } = require('../dist/auth/authorization')
const { FulfillmentController } = require('../dist/fulfillment/fulfillment.controller')
const { CareController } = require('../dist/admin/care.controller')
const { FulfillmentService } = require('../dist/fulfillment/fulfillment.service')
const { UsersService } = require('../dist/admin/users.service')
const { CareService } = require('../dist/admin/care.service')
const { DashboardService } = require('../dist/dashboard/dashboard.service')
const { lockPlan, materialsFor } = require('../dist/dashboard/planning')
const { approvePurchaseOrder, sendPurchaseOrderToSupplier, updatePurchaseOrderPrices } = require('../dist/inventory/inventory')
const { businessDate } = require('../dist/fulfillment/quality')
const { getMinSelectableDeliveryDate, toIsoDate } = require('../dist/catalog/schedule')

const hasStatus = status => error => error.getStatus?.() === status
function allowed(controller, method, role) {
  return new RolesGuard(new Reflector()).canActivate({
    getHandler: () => controller.prototype[method],
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ principal: { id: 'actor', role } }) }),
  })
}
function freeze(t, date) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(date + 'T12:00:00+07:00') })
}
function fulfillment(overrides = {}) {
  const batch = {
    id: 'batch', delivery_date: '2026-12-21', status: 'IN_PROGRESS', shelf_life_days: 3,
    core_temp_c: null, qc_note: null, cooked_at: null, qc_checked_at: null, expiry_date: null,
    material_requirements: [{ ingredient_id: 'rice', required_qty: 1 }],
    material_lots: [{ ingredient_id: 'rice', used_qty: 1, expiry_date: '2026-12-30' }], ...overrides,
  }
  const state = { production: { delivery_date: batch.delivery_date, batches: [batch] }, dispatch: [] }
  const repository = { edit: async (_kind, _id, work) => work(state, {}) }
  return { batch, service: new FulfillmentService(repository, {}) }
}

test('warehouse can read production; unauthorized roles remain denied', () => {
  for (const role of ['ADMIN', 'KITCHEN', 'PACKER', 'WAREHOUSE'])
    assert.equal(allowed(FulfillmentController, 'production', role), true)
  for (const role of ['CUSTOMER', 'CSKH'])
    assert.throws(() => allowed(FulfillmentController, 'production', role), hasStatus(403))
})

test('only ADMIN can mutate refunds', () => {
  assert.equal(allowed(CareController, 'refund', 'ADMIN'), true)
  for (const role of ['CUSTOMER', 'WAREHOUSE', 'KITCHEN', 'PACKER', 'CSKH'])
    assert.throws(() => allowed(CareController, 'refund', role), hasStatus(403))
})

test('EXPECTED #1: missing, short and oversized staff passwords rejected before DB writes', async () => {
  let writes = 0
  const service = new UsersService({ transaction: async () => { writes++ } }, {}, {})
  for (const password of [undefined, '', '1234567', 'x'.repeat(257)])
    await assert.rejects(service.create({ id: 'admin' }, {
      email: 'staff@example.test', full_name: 'Staff', role_code: 'KITCHEN', status: 'ACTIVE', password,
    }), hasStatus(400))
  assert.equal(writes, 0)
})

test('EXPECTED #1: staff passwords of length 8 and 256 pass validation and reach persistence', async () => {
  const reached = new Error('audit persistence boundary')
  const service = new UsersService({ transaction: async () => { throw reached } }, {}, {})
  for (const password of ['x'.repeat(8), 'x'.repeat(256)])
    await assert.rejects(service.create({ id: 'admin' }, {
      email: 'staff@example.test', full_name: 'Staff', role_code: 'KITCHEN', status: 'ACTIVE', password,
    }), error => error === reached)
})

test('early QC is rejected before mutating a Dec 21 batch', async t => {
  freeze(t, '2026-12-16')
  const { batch, service } = fulfillment()
  const before = structuredClone(batch)
  await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: 'audit' }), error => {
    assert.equal(error.getStatus(), 409)
    assert.equal(error.getResponse().code, 'BATCH_EXPIRY_BEFORE_DELIVERY')
    assert.equal(error.getResponse().earliest_cook_date, '2026-12-18')
    return true
  })
  assert.deepEqual(batch, before)
  await assert.rejects(service.portion('batch'), hasStatus(409))
})

test('re-QC preserves cooking time and expiry, including a failed temperature attempt', async t => {
  freeze(t, '2026-12-18')
  const { batch, service } = fulfillment()
  await service.qc('batch', { core_temp_c: 6, qc_note: 'first' })
  const firstCookedAt = batch.cooked_at
  t.mock.timers.tick(86400000)
  await service.qc('batch', { core_temp_c: 4, qc_note: 'repeat' })
  assert.equal(batch.cooked_at, firstCookedAt)
  assert.notEqual(batch.qc_checked_at, firstCookedAt)
  assert.equal(batch.expiry_date, '2026-12-21')
  await service.portion('batch')
  assert.equal(batch.status, 'PORTIONED')
})

test('PLANNED batch without issued materials cannot pass QC or portion', async t => {
  freeze(t, '2026-12-18')
  const { batch, service } = fulfillment({ status: 'PLANNED', material_lots: [] })
  await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: '' }), hasStatus(409))
  await assert.rejects(service.portion('batch'), hasStatus(409))
  assert.equal(batch.status, 'PLANNED')
  assert.deepEqual(batch.material_lots, [])
})

test('EXPECTED #3: ingredient expiry caps meal expiry and blocks portioning', async t => {
  freeze(t, '2026-12-18')
  const { batch, service } = fulfillment({ material_lots: [{ ingredient_id: 'rice', used_qty: 1, expiry_date: '2026-12-20' }] })
  await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: 'audit' }), hasStatus(409))
  assert.equal(batch.status, 'IN_PROGRESS')
  await assert.rejects(service.portion('batch'), hasStatus(409))
})

test('EXPECTED #3: valid production window succeeds; portioned batch rejects later QC', async t => {
  freeze(t, '2026-12-18')
  const { batch, service } = fulfillment()
  assert.equal((await service.qc('batch', { core_temp_c: 6, qc_note: 'warm' })).passed, false)
  assert.equal(batch.status, 'IN_PROGRESS')
  await service.qc('batch', { core_temp_c: 5, qc_note: 'cooled' })
  await service.portion('batch')
  await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: 'again' }), hasStatus(409))
})

test('unpriced draft requires a valid quote before approval and sending', async () => {
  const result = {
    plan: { id: 'plan', delivery_date: '2026-12-21', total_deliveries: 0 },
    missing_recipe_dishes: [], batches: [], draft_purchase_orders: [],
    materials: [{ ingredient_id: 'ingredient', ingredient_name: 'Rice', unit: 'kg', gross_qty: 1, to_buy_qty: 1 }],
  }
  const state = { catalog: { dishes: [] }, inventory: {
    inventory_lots: [], purchase_orders: [], suppliers: [{ id: 'supplier', name: 'Supplier' }],
  } }
  await lockPlan(result, state, {}, { lockWithOrders: async () => [] })
  const po = state.inventory.purchase_orders[0]
  assert.equal(po.items[0].unit_price, null)
  assert.equal(result.draft_purchase_orders[0].estimated_total_vnd, null)
  assert.equal(result.draft_purchase_orders[0].pricing_status, 'MISSING_PRICE')
  assert.throws(() => approvePurchaseOrder(state, 'admin', po.id), hasStatus(409))
  po.status = 'APPROVED'
  assert.throws(() => sendPurchaseOrderToSupplier(state, po.id), hasStatus(409))
  po.status = 'DRAFT'
  for (const price of [null, 0, -1, 1.5, '100', 1000000000000])
    assert.throws(() => updatePurchaseOrderPrices(state, po.id, { items: [{ purchase_order_item_id: po.items[0].id, unit_price: price }] }), hasStatus(400))
  const quoted = updatePurchaseOrderPrices(state, po.id, { items: [{ purchase_order_item_id: po.items[0].id, unit_price: 100 }] })
  assert.equal(quoted.estimated_total_vnd, 100)
  assert.equal(quoted.pricing_status, 'PRICED')
  approvePurchaseOrder(state, 'admin', po.id)
  const sent = sendPurchaseOrderToSupplier(state, po.id)
  assert.equal(sent.status, 'SENT')
  assert.equal(sent.items[0].unit_price, 100)
  assert.throws(() => updatePurchaseOrderPrices(state, po.id, { items: [{ purchase_order_item_id: po.items[0].id, unit_price: 200 }] }), hasStatus(409))
})

test('EXPECTED #11: BOM respects configured waste 0 and 3 percent', () => {
  const plan = { plan: { id: 'plan', delivery_date: '2026-12-21' },
    batches: [{ dish_id: 'dish', portion_factor: 1, planned_portions: 10 }] }
  const state = {
    recipes: { dish: [{ ingredient_id: 'ingredient', qty_per_portion: 1 }] },
    inventory: { inventory_lots: [], purchase_orders: [] }, claimed: new Map(),
    catalog: { system_settings: [{ setting_key: 'BOM_WASTE_PCT', setting_value: '0' }] },
  }
  assert.equal(materialsFor(plan, state)[0].gross_qty, 10)
  state.catalog.system_settings[0].setting_value = '3'
  assert.equal(materialsFor(plan, state)[0].gross_qty, 10.31)
})

test('KPI percentages return null without denominator and expose calculation windows', async () => {
  const query = async sql => {
    if (sql.includes('paid_orders AS')) return [{ numerator: '0', denominator: 0, base_numerator: '0', base_denominator: 0 }]
    if (sql.includes('WITH actual AS')) return [{ cost_vnd: null, cost_source: 'NO_DATA' }]
    if (sql.includes('waste_value')) return [{ waste_value: '0', input_value: '0', missing_cost_count: 0 }]
    return [{ numerator: 0, denominator: 0 }]
  }
  const service = new DashboardService({ paidOrders: async () => [] }, {
    source: { manager: { find: async () => [], query, findOneBy: async () => null } },
  })
  const { kpi, kpi_status } = await service.dashboard('2026-12-21')
  const keys = ['food_cost_pct', 'material_waste_pct', 'packing_error_pct',
    'on_time_delivery_pct', 'reorder_rate_pct', 'support_sla_48h_pct']
  for (const key of keys) {
    assert.equal(kpi[key], null)
  }
  assert.equal(kpi_status.food_cost_pct, 'NO_DATA')
  assert.equal(kpi_status.material_waste_pct, 'ROLLING_30_DAYS')
  assert.equal(kpi_status.reorder_rate_pct, 'ROLLING_90_DAYS')
  assert.equal(kpi_status.support_sla_48h_pct, 'ROLLING_30_DAYS')
})

test('authorized refund approval still requires payment simulation enabled', async t => {
  const old = process.env.ENABLE_PAYMENT_SIMULATION
  t.after(() => {
    if (old === undefined) delete process.env.ENABLE_PAYMENT_SIMULATION
    else process.env.ENABLE_PAYMENT_SIMULATION = old
  })
  delete process.env.ENABLE_PAYMENT_SIMULATION
  const state = {
    orders: [{ order: { id: 'order' } }],
    cases: [{ id: 'case', order_id: 'order', refunds: [{ id: 'refund', status: 'PENDING' }] }],
  }
  let saves = 0
  const service = new CareService({ transaction: async work => work({}) }, {
    lockMatching: async () => state, save: async () => { saves++ },
  })
  await assert.rejects(service.refund({ id: 'admin', role: 'ADMIN' }, 'refund', 'approve'),
    error => error.getStatus?.() === 403 && error.message === 'Refund simulation disabled')
  assert.equal(saves, 0)
})

test('REPORT CORRECTION: minimum delivery is calendar days +3 then weekend rollover', () => {
  assert.equal(toIsoDate(getMinSelectableDeliveryDate(new Date(2026, 11, 16))), '2026-12-21')
  assert.equal(toIsoDate(getMinSelectableDeliveryDate(new Date(2026, 11, 17))), '2026-12-21')
  // Three working days from Thu Dec 17 would instead be Tue Dec 22.
})

test('QC checks every ingredient and total quantities across issued lots', async t => {
  freeze(t, '2026-12-18')
  for (const lots of [[], [{ ingredient_id: 'rice', used_qty: 0.9, expiry_date: '2026-12-30' }],
    [{ ingredient_id: 'other', used_qty: 10, expiry_date: '2026-12-30' }]]) {
    const { service } = fulfillment({ material_lots: lots })
    await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: '' }),
      e => e.getResponse().code === 'BATCH_MATERIALS_INCOMPLETE')
  }
  const { batch, service } = fulfillment({ material_lots: [
    { ingredient_id: 'rice', used_qty: 0.4, expiry_date: '2026-12-21' },
    { ingredient_id: 'rice', used_qty: 0.6, expiry_date: '2026-12-30' },
  ] })
  assert.equal((await service.qc('batch', { core_temp_c: 4, qc_note: '' })).passed, true)
  assert.equal(batch.expiry_date, '2026-12-21')
})

test('missing recipe snapshot or lot expiry blocks QC', async t => {
  freeze(t, '2026-12-18')
  for (const override of [{ material_requirements: [] },
    { material_lots: [{ ingredient_id: 'rice', used_qty: 1 }] }]) {
    const { service } = fulfillment(override)
    await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: '' }), hasStatus(409))
  }
})

test('expired legacy QC cannot be refreshed or portioned', async t => {
  freeze(t, '2026-12-20')
  const { batch, service } = fulfillment({
    status: 'QC_PASSED', cooked_at: '2026-12-16T05:00:00.000Z', expiry_date: '2026-12-19', core_temp_c: 4,
  })
  const before = structuredClone(batch)
  await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: '' }), hasStatus(409))
  await assert.rejects(service.portion('batch'), hasStatus(409))
  assert.deepEqual(batch, before)
})

test('QC date boundary uses Vietnam midnight regardless of host timezone', async t => {
  assert.equal(businessDate(new Date('2026-12-17T16:59:59Z')), '2026-12-17')
  assert.equal(businessDate(new Date('2026-12-17T17:00:00Z')), '2026-12-18')
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T16:59:59Z') })
  const { batch, service } = fulfillment()
  await assert.rejects(service.qc('batch', { core_temp_c: 4, qc_note: '' }), hasStatus(409))
  t.mock.timers.tick(1000)
  await service.qc('batch', { core_temp_c: 4, qc_note: '' })
  assert.equal(batch.expiry_date, '2026-12-21')
})

test('price updates reject duplicate and foreign line IDs atomically', () => {
  const po = { id: 'po', status: 'DRAFT', items: [{ id: 'line', unit_price: null }] }
  const state = { inventory: { purchase_orders: [po] } }
  for (const items of [[], [null],
    [{ purchase_order_item_id: 'line', unit_price: 100 }, { purchase_order_item_id: 'foreign', unit_price: 100 }],
    [{ purchase_order_item_id: 'line', unit_price: 100 }, { purchase_order_item_id: 'line', unit_price: 200 }]]) {
    assert.throws(() => updatePurchaseOrderPrices(state, 'po', { items }), hasStatus(400))
    assert.equal(po.items[0].unit_price, null)
  }
})
