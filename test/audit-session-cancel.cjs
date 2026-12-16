// Observations of current defects, not acceptance tests for a fix.
// Real Nest HTTP + isolated PostgreSQL; FE API modules executed in a Node VM.
// Browser rendering/CORS are not exercised. No production/FE files are modified.
require('reflect-metadata')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const { randomUUID, createHash } = require('node:crypto')
const { NestFactory } = require('@nestjs/core')
const { DataSource } = require('typeorm')
const { AppModule } = require('../dist/app.module')
const { withIsolatedDatabase } = require('./isolated-database.cjs')
const { buildFiveDaySchedule, getMinSelectableDeliveryDate, toIsoDate } = require('../dist/catalog/schedule')

function frontend(base) {
  const root = process.env.FE_ROOT || path.resolve(__dirname, '../../eatclean-FE')
  const storage = new Map()
  const requests = []
  const cache = new Map()
  const context = vm.createContext({
    FormData, AbortController, DOMException, console,
    window: {
      setTimeout, clearTimeout,
      localStorage: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: key => storage.delete(key),
      },
    },
    fetch: (url, options) => {
      requests.push({ path: new URL(url).pathname, authenticated: Boolean(new Headers(options?.headers).get('authorization')) })
      return fetch(url, options)
    },
  })
  function load(relative) {
    const file = path.resolve(root, relative)
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }
    cache.set(file, module)
    const source = fs.readFileSync(file, 'utf8').replaceAll('import.meta.env', JSON.stringify({ VITE_USE_MOCK: 'false', VITE_API_BASE_URL: base }))
    const code = ts.transpileModule(source, {
      fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    const requireLive = name => {
      if (name.endsWith('/shared/api/client')) return load('src/shared/api/client.ts')
      if (name.endsWith('/meal-catalog/schedule')) return load('src/features/meal-catalog/schedule.ts')
      // These imports are only consumed by mock-mode branches, except storage key constants.
      if (name.endsWith('/mockSync')) return { STOREFRONT_STORAGE_KEYS: { myOrders: 'mock-orders', checkoutOrders: 'mock-checkout', supportCases: 'mock-support' } }
      if (name.endsWith('/mock') || name === './mock' || name.endsWith('/meal-catalog/api')) return {}
      throw new Error('Unexpected FE runtime import: ' + name)
    }
    const run = vm.runInContext('(function(require,module,exports){' + code + '\n})', context, { filename: file })
    run(requireLive, module, module.exports)
    return module.exports
  }
  return { auth: load('src/features/auth-account/api.ts'), orders: load('src/features/my-orders/api.ts'),
    client: load('src/shared/api/client.ts'), storage, requests }
}

async function run() {
  const app = await NestFactory.create(AppModule, { logger: false })
  app.setGlobalPrefix('api')
  try {
    await app.listen(0, '127.0.0.1')
    const base = await app.getUrl() + '/api'
    const pool = app.get(DataSource)
    let checks = 0
    async function api(token, route, method = 'GET', body, expected = 200) {
      const result = await fetch(base + route, {
        method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      assert.equal(result.status, expected, method + ' ' + route)
      checks++
      const text = await result.text()
      return text ? JSON.parse(text) : undefined
    }
    const credentials = { email: 'audit-session@example.test', password: randomUUID(), full_name: 'Audit User', phone: '0900000000' }
    await api('', '/auth/register', 'POST', credentials, 201)
    const fe = frontend(base)
    const session = await fe.auth.login(credentials)
    assert.match(session.access_token, /^[0-9a-f]{64}$/)
    assert.equal(fe.storage.size, 1)
    assert.equal((await fe.auth.getCurrentSession()).user.id, session.user.id)
    assert.equal((await fe.auth.getAccountOverview()).user.id, session.user.id)
    await fe.client.apiRequest('/orders/me')
    const freshFe = frontend(base)
    for (const [key,value] of fe.storage) freshFe.storage.set(key,value)
    assert.equal((await freshFe.auth.getCurrentSession()).user.id,session.user.id)
    console.log('PASS: FE persists token, authenticates requests and restores session in a fresh context')
    const catalog = await api('', '/catalog')
    const pkg = catalog.packages[0]
    const dish = catalog.weekly_menus[0].days[0].items[0].dish
    const days = buildFiveDaySchedule(toIsoDate(getMinSelectableDeliveryDate()), catalog.weekly_menus)
    const items = days.flatMap(d => pkg.meal_slots.flatMap(s => Array.from({ length: s.dish_count }, (_, i) => ({
      day_sequence: d.day_sequence, meal_slot: s.meal_slot, slot_index: i + 1, item_type: 'DISH', dish_id: dish.id, quantity: 1,
    }))))
    const order = await api(session.access_token, '/orders', 'POST', {
      package_id: pkg.id, delivery_zone_id: catalog.delivery_zones[0].id,
      ship_to_name: 'Audit', ship_to_phone: '0900000000', ship_to_address: 'Test fixture only',
      custom_count: 0, delivery_dates: days.map(d => d.delivery_date), items,
    }, 201)
    const code = order.order.order_code
    assert.equal(order.order.status, 'PLACED')
    assert.equal(order.payment.status, 'UNPAID')
    const detail = await api(session.access_token, '/orders/' + code)
    assert.equal(fe.orders.getOrderCancelEligibility(detail).canCancel, true)
    const cancelled=await fe.orders.cancelMyOrder(code,{reason:'audit'})
    assert.equal(cancelled.order.status,'CANCELLED')
    assert.equal(cancelled.payment.status,'CANCELLED')
    assert.equal((await fe.orders.cancelMyOrder(code,{})).order.status,'CANCELLED')
    assert.equal((await api(session.access_token, '/support-cases/me')).length,0)
    console.log('PASS: FE authenticated unpaid cancellation succeeds, repeats safely and creates no refund case')
    const another = await api('', '/auth/register', 'POST', { ...credentials, email: 'audit-other@example.test' }, 201)
    await api(another.access_token, '/orders/' + code + '/cancel', 'POST', {}, 404)
    await fe.auth.logout()
    assert.equal(fe.storage.size,0)
    assert.equal(await api(session.access_token, '/auth/me'), null)
    await api(session.access_token, '/orders/me', 'GET', undefined, 401)
    console.log('PASS controls: order ownership protected; authenticated logout revokes token; ' + checks + ' direct HTTP checks plus actual FE live-module calls')
  } finally {
    await app.close()
  }
}

withIsolatedDatabase(run).catch(error => { console.error(error); process.exitCode = 1 })
