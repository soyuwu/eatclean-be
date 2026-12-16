const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

async function profileChecks(api, user, zone, allergen) {
  const address = {
    recipient_name: 'Recipient',
    phone: '0900000000',
    address_line: 'One',
    delivery_zone_id: zone.id,
    is_default: false,
  }
  const first = await api(user, '/account/addresses', 'POST', address)
  const next = await api(user, '/account/addresses', 'POST', {
    ...address,
    address_line: 'Two',
    is_default: true,
  })
  assert.equal(
    (await api(user, '/account/overview')).addresses.find((a) => a.id === first.id).is_default,
    false,
  )
  await api(user, '/account/addresses/' + first.id, 'PUT', { ...address, address_line: 'Edited' })
  await api(user, '/account/addresses/' + first.id + '/default', 'PATCH')
  await api(user, '/account/addresses/' + first.id, 'DELETE', undefined, 204)
  assert.equal(
    (await api(user, '/account/overview')).addresses.find((a) => a.id === next.id).is_default,
    true,
  )
  await api(user, '/account/profile', 'PATCH', { full_name: 'Updated customer', phone: null })
  const fields = {
    gender: 'MALE',
    birth_date: '1998-02-10',
    height_cm: 170,
    weight_kg: 70,
    activity_level: 'MODERATE',
    goal: 'MAINTAIN',
  }
  await api(user, '/account/customer-profile', 'PUT', fields)
  const result = await api(user, '/tdee/calculate', 'POST', {
    ...fields,
    taste_preference: 'BALANCED',
    allergen_ids: [allergen.id],
  })
  assert.deepEqual((await api(user, '/tdee/bootstrap')).last_result, result)
  assert.deepEqual(await api(user, '/account/allergies'), [allergen.id])
  await api(user, '/tdee/reset', 'POST', undefined, 204)
  assert.equal((await api(user, '/tdee/bootstrap')).last_result, null)
}

async function allocationChecks(api, roles, pool, days) {
  const { ADMIN: admin, WAREHOUSE: warehouse, KITCHEN: kitchen } = roles
  const inventory = () => api(warehouse, '/admin/procurement-inventory')
  const supplier = (await inventory()).suppliers[0]
  const date = days[1].delivery_date,
    later = days[2].delivery_date
  const planning = (day) => api(admin, '/admin/planning?delivery_date=' + day)
  const need = (await planning(date)).materials[0].gross_qty
  const po = await api(admin, '/admin/purchase-orders', 'POST', {
    supplier_id: supplier.id,
    po_type: 'FRESH',
    expected_date: date,
    ingredient_name: 'Rice',
    unit: 'kg',
    ordered_qty: 2 * need,
    unit_price: 100,
  })
  assert.equal(po.items[0].ingredient_id, 'rice')
  await api(admin, '/admin/purchase-orders/' + po.id + '/approve', 'POST')
  await api(warehouse, '/admin/purchase-orders/' + po.id + '/send', 'POST')
  assert.equal((await planning(date)).materials[0].incoming_qty, 2 * need)
  await api(admin, '/admin/planning/cutoff', 'POST', { delivery_date: date })
  assert.equal((await planning(later)).materials[0].incoming_qty, need)
  await api(admin, '/admin/planning/cutoff', 'POST', { delivery_date: later })
  const receipt = {
    items: [
      {
        purchase_order_item_id: po.items[0].id,
        received_qty: 2 * need,
        lot_code: 'ALLOCATED',
        expiry_date: date,
      },
    ],
  }
  await api(warehouse, '/admin/purchase-orders/' + po.id + '/receive', 'POST', receipt, 409)
  assert.ok(!(await inventory()).inventory_lots.some((l) => l.lot_code === 'ALLOCATED'))
  receipt.items[0].expiry_date = '2099-01-01'
  await api(warehouse, '/admin/purchase-orders/' + po.id + '/receive', 'POST', receipt)
  const lot = (await inventory()).inventory_lots.find((l) => l.lot_code === 'ALLOCATED')
  assert.equal(lot.reserved_qty, 2 * need)
  const batch = (await api(kitchen, '/admin/production-packing?delivery_date=' + date)).batches[0]
  const issue = { inventory_lot_id: lot.id, production_batch_id: batch.id, qty: 2 * need }
  await api(warehouse, '/admin/inventory/issue-fefo', 'POST', issue, 409)
  await api(warehouse, '/admin/inventory/issue-fefo', 'POST', { ...issue, qty: need })
  const remaining = await pool.query(
    'SELECT delivery_day_plan_id,reserved_qty FROM stock_reservations WHERE inventory_lot_id=$1 AND released_at IS NULL',
    [lot.id],
  )
  assert.deepEqual(
    remaining.map((r) => [r.delivery_day_plan_id, Number(r.reserved_qty)]),
    [['plan-' + later, need]],
  )
}

async function staffChecks(api, roles, catalog, pool) {
  const { ADMIN: admin, CUSTOMER: user, WAREHOUSE: warehouse } = roles
  const contract = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../docs/API_CONTRACT.md'),
    'utf8',
  )
  const routes = [
    ...contract.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| \/api(\/(?:admin|webhooks)\/[^ ]+) \|/gm),
  ].filter(([, , route]) => route !== '/webhooks/sepay') // SePay uses its own API key, not staff sessions.
  assert.equal(routes.length, 48)
  for (const [, method, pattern] of routes) {
    const path = pattern.replace(/:\w+/g, 'fixture')
    const body = method === 'GET' ? undefined : {}
    await api('', path, method, body, 401)
    await api(user, path, method, body, 403)
  }
  const staff = {
    role_code: 'KITCHEN',
    status: 'ACTIVE',
    email: 'new-staff@example.test',
    full_name: 'New staff',
    phone: null,
    password: 'staff-password-1215',
  }
  await api(admin, '/admin/users', 'POST', { ...staff, password: undefined }, 400)
  for (const password of ['short', '', null, 12345678, ['password'], 'x'.repeat(257)])
    await api(admin, '/admin/users', 'POST', { ...staff, password }, 400)
  await api(user, '/admin/users', 'POST', staff, 403)
  const created = await api(admin, '/admin/users', 'POST', staff)
  assert.ok(!Object.hasOwn(created, 'password_hash'))
  assert.ok(!Object.hasOwn(created, 'password'))
  const firstLogin = await api('', '/auth/login', 'POST', { email: staff.email, password: staff.password })
  assert.equal(firstLogin.role.code, 'KITCHEN')
  const changed = await api(admin, '/admin/users/' + created.id, 'PUT', { ...staff, password: undefined, role_code: 'PACKER' })
  assert.equal(changed.role_code, 'PACKER')
  await api(firstLogin.access_token, '/admin/production-packing?delivery_date=2026-12-15', 'GET', undefined, 401)
  const secondLogin = await api('', '/auth/login', 'POST', { email: staff.email, password: staff.password })
  assert.equal(secondLogin.role.code, 'PACKER')
  await api(admin, '/admin/users/' + created.id, 'PUT', { ...staff, password: '' }, 400)
  await api(admin, '/admin/users/' + created.id, 'PATCH', { password: 'unsupported-password' }, 400)
  const resetToken = 'a'.repeat(64)
  const resetHash = require('node:crypto').createHash('sha256').update(resetToken).digest('hex')
  await pool.query("INSERT INTO password_resets(account_id,token_hash,expires_at) VALUES($1,$2,now()+interval '20 minutes')", [created.id, resetHash])
  const newPassword = 'changed-password-1215'
  await api(admin, '/admin/users/' + created.id, 'PUT', { ...staff, role_code: 'CSKH', password: newPassword })
  await api(secondLogin.access_token, '/admin/support-cases', 'GET', undefined, 401)
  await api('', '/auth/login', 'POST', { email: staff.email, password: staff.password }, 401)
  await api('', '/auth/reset-password', 'POST', { token: resetToken, password: 'obsolete-reset-password' }, 400)
  const careLogin = await api('', '/auth/login', 'POST', { email: staff.email, password: newPassword })
  assert.equal(careLogin.role.code, 'CSKH')
  await api(careLogin.access_token, '/admin/support-cases')
  await api(admin, '/admin/users/' + created.id, 'PATCH', { status: 'LOCKED' }, 204)
  await api('', '/auth/login', 'POST', { email: staff.email, password: newPassword }, 401)
  const self = { ...staff, email: 'self-admin@example.test', role_code: 'ADMIN' }
  const selfCreated = await api(admin, '/admin/users', 'POST', self)
  const selfLogin = await api('', '/auth/login', 'POST', { email: self.email, password: self.password })
  await api(selfLogin.access_token, '/admin/users/' + selfCreated.id, 'PUT', { ...self, password: newPassword })
  await api(selfLogin.access_token, '/admin/catalog-system', 'GET', undefined, 401)
  await api('', '/auth/login', 'POST', { email: self.email, password: newPassword })
  const pack = await api(admin, '/admin/packages', 'POST', {
    ...catalog.packages[0],
    code: 'REGRESSION',
    name: 'Regression package',
  })
  assert.equal((await api('', '/packages')).find((p) => p.id === pack.id).meal_slots.length, 2)
  const addon = await api(admin, '/admin/add-ons', 'POST', {
    name: 'Regression add-on',
    price: 1200,
    is_active: true,
  })
  await api(admin, '/admin/add-ons/' + addon.id, 'PUT', { ...addon, price: 1300 })
  assert.equal((await api('', '/add-on-products')).find((a) => a.id === addon.id).price, 1300)
  const dish = await api(admin, '/admin/dishes', 'POST', {
    name: 'Regression dish',
    kcal: 350,
    protein_g: 10,
    carb_g: 20,
    fat_g: 4,
    shelf_life_days: 3,
    is_active: true,
    allergen_names: [],
  })
  await api(
    admin,
    '/admin/dishes/' + dish.id + '/recipe',
    'PUT',
    { recipe_items: [{ ingredient_id: 'rice', ingredient_name: 'Rice', unit: 'kg', qty_per_portion: 0.1 }] },
    204,
  )
  const menu = { week_start_date: '2099-01-05', week_label: 'Test menu', slot_dish_map: {} }
  for (let day = 0; day < 5; day++)
    for (const slot of ['BREAKFAST', 'LUNCH', 'DINNER']) menu.slot_dish_map[day + '-' + slot] = dish.id
  const weekly = await api(admin, '/admin/weekly-menus', 'POST', menu)
  await api(admin, '/admin/weekly-menus/' + weekly.id, 'PUT', { ...menu, week_label: 'Edited menu' })
  await api(admin, '/admin/weekly-menus/' + weekly.id + '/publish', 'POST', undefined, 204)
  assert.equal((await api('', '/catalog')).weekly_menus.find((m) => m.id === weekly.id).days.length, 5)
  await api(admin, '/admin/system-settings/cutoff', 'PATCH', { setting_value: '23:58' })
  const zone = catalog.delivery_zones[0]
  await api(admin, '/admin/delivery-zones/' + zone.id + '/toggle', 'PATCH', undefined, 204)
  await api('', '/shipping/quote?delivery_zone_id=' + zone.id, 'GET', undefined, 404)
  await api(admin, '/admin/delivery-zones/' + zone.id + '/toggle', 'PATCH', undefined, 204)
  const sup = await api(admin, '/admin/suppliers', 'POST', { name: 'Dry goods supplier' })
  await api(admin, '/admin/suppliers/' + sup.id, 'PUT', { name: 'Updated supplier' })
  assert.equal((await api(admin, '/admin/suppliers/' + sup.id + '/toggle', 'PATCH')).is_paused, true)
  await api(admin, '/admin/suppliers/' + sup.id + '/toggle', 'PATCH')
  const po = await api(admin, '/admin/purchase-orders', 'POST', {
    supplier_id: sup.id,
    po_type: 'DRY_PACKAGING',
    expected_date: '2099-01-05',
    ingredient_name: 'Box',
    unit: 'piece',
    ordered_qty: 10,
    unit_price: 100,
  })
  const path = '/admin/purchase-orders/' + po.id
  await api(admin, path + '/approve', 'POST')
  await api(warehouse, path + '/send', 'POST')
  const partial = await api(warehouse, path + '/receive', 'POST', {
    items: [
      { purchase_order_item_id: po.items[0].id, received_qty: 2, lot_code: 'BOX', expiry_date: '2099-01-15' },
    ],
  })
  assert.equal(partial.status, 'PARTIALLY_RECEIVED')
  const second = await api(warehouse, path + '/receive', 'POST', {
    items: [
      { purchase_order_item_id: po.items[0].id, received_qty: 1, lot_code: 'BOX', expiry_date: '2099-01-15' },
    ],
  })
  assert.equal(second.items[0].received_qty_total, 3)
  await api(admin, path + '/shortage', 'POST', { strategy: 'EMERGENCY_PO' })
  const inventory = await api(warehouse, '/admin/procurement-inventory')
  assert.equal(
    inventory.purchase_orders.find((p) => p.po_code === po.po_code + '-BU').items[0].ordered_qty,
    7,
  )
  const lot = inventory.inventory_lots.find((l) => l.lot_code === 'BOX')
  await api(
    warehouse,
    '/admin/inventory/discard',
    'POST',
    { inventory_lot_id: lot.id, qty: 1, reason: 'DISCARD_DAMAGED' },
    204,
  )
  assert.equal(
    (await api(warehouse, '/admin/procurement-inventory')).inventory_lots.find((l) => l.id === lot.id)
      .quantity_on_hand,
    2,
  )
}

async function relationalChecks(api, roles, pool, catalog, order, extra, bag, days) {
  const { ADMIN: admin, CUSTOMER: user } = roles
  await staffChecks(api, roles, catalog, pool)
  await profileChecks(api, user, catalog.delivery_zones[0], catalog.allergens[0])
  const review = { order_delivery_id: bag.order_delivery_id, rating: 4, comment: 'Good' }
  const savedReview = await api(user, '/reviews', 'POST', review)
  assert.deepEqual((await api(user, '/orders/' + order.order.order_code)).deliveries[0].review, savedReview)
  await api(user, '/reviews', 'POST', review, 409)
  await allocationChecks(api, roles, pool, days)
  const pkg = catalog.packages.find((p) => p.id === order.order.package_id)
  const dish = catalog.weekly_menus[0].days[0].items[0].dish
  await api(admin, '/admin/packages/' + pkg.id, 'PUT', {
    ...pkg,
    name: 'New catalog name',
    price: pkg.price + 10000,
  })
  await api(admin, '/admin/dishes/' + dish.id, 'PUT', { ...dish, name: 'New dish name', allergen_names: [] })
  const purchase = await api(user, '/orders/' + order.order.order_code + '/checkout')
  assert.equal(purchase.package_name, pkg.name)
  assert.equal(purchase.order.package_price, pkg.price)
  assert.deepEqual(purchase.order_items, order.order_items)
  assert.equal(purchase.payment.amount, order.payment.amount)
  const attempts = await pool.query('SELECT id,status FROM payments WHERE order_id=$1 ORDER BY attempt', [
    order.order.id,
  ])
  assert.deepEqual(
    attempts.map((p) => p.status),
    ['EXPIRED', 'PAID'],
  )
  assert.equal(attempts[1].id, purchase.payment.id)
  const rejected = (sql, params, code) => assert.rejects(pool.query(sql, params), (e) => e.code === code)
  await rejected(
    'INSERT INTO customer_allergies VALUES ($1,$2,$3)',
    [randomUUID(), 'unknown', catalog.allergens[0].id],
    '23503',
  )
  await rejected("INSERT INTO roles VALUES ('duplicate','ADMIN','Test')", [], '23505')
  await rejected('UPDATE reviews SET rating=6 WHERE id=$1', [savedReview.id], '23514')
  const originalCase = await pool.manager.findOneByOrFail('support_cases', { order_id: extra.order.id })
  await rejected(
    'UPDATE support_cases SET order_delivery_id=$1 WHERE id=$2',
    [bag.order_delivery_id, originalCase.id],
    '23514',
  )
  const delivery = order.order_deliveries[4]
  await rejected('DELETE FROM order_deliveries WHERE id=$1', [delivery.id], '23514')
  assert.ok(await pool.manager.findOneBy('order_deliveries', { id: delivery.id }))
  const ref = await pool.manager.findOneByOrFail('refunds', { support_case_id: originalCase.id })
  await rejected('UPDATE refunds SET payment_id=$1 WHERE id=$2', [purchase.payment.id, ref.id], '23514')
  await rejected('UPDATE refunds SET amount=amount+1 WHERE id=$1', [ref.id], '23514')
  const schema = await pool.query(
    "SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND data_type='jsonb' ORDER BY table_name",
  )
  assert.deepEqual(schema, [
    { table_name: 'notification_outbox', column_name: 'payload' },
    { table_name: 'survey_results', column_name: 'result' },
  ])
  assert.equal(pool.entityMetadatas.length, 48)
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace",
      )
    )[0].n,
    68,
  )
  console.log(
    'PASS: historical pricing, payment attempts, survey, default addresses, reviews, cross-plan PO allocation, FEFO ownership and relational constraints',
  )
}
module.exports = { relationalChecks }
