const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { mock } = require('node:test')
const { Pool } = require('pg')
const { NestFactory, ModulesContainer } = require('@nestjs/core')
const { RequestMethod } = require('@nestjs/common')
const { PATH_METADATA, METHOD_METADATA, MODULE_METADATA, ROUTE_ARGS_METADATA, HEADERS_METADATA } = require('@nestjs/common/constants')
const { RouteParamtypes } = require('@nestjs/common/enums/route-paramtypes.enum')
const path = require('node:path')
const { SchedulerRegistry } = require('@nestjs/schedule')
const { AppModule } = require('../dist/app.module')
const { DatabaseService } = require('../dist/database.service')
const original = require('../dist/refactor-baseline/app.module')
const { buildFiveDaySchedule, getMinSelectableDeliveryDate, toIsoDate } = require('../dist/refactor-baseline/catalog/schedule')

async function start(module) {
  const app = await NestFactory.create(module, {logger:false, abortOnError:false})
  app.setGlobalPrefix('api')
  await app.listen(0, '127.0.0.1')
  return app
}

async function request(url, route, method = 'GET', token, body) {
  const headers = {'content-type':'application/json'}
  if (token) headers.authorization = 'Bearer ' + token
  const response = await fetch(url + '/api' + route, {method, headers, body:JSON.stringify(body)})
  const content = response.headers.get('content-type')
  const data = content?.includes('application/json') ? await response.json() : await response.text()
  return {status:response.status, content, cache:response.headers.get('cache-control'), data}
}

async function databaseSnapshot(pool) {
  const result = {}
  for (const [table,key] of [['accounts','id'],['operations','id'],['sessions','token_hash'],['password_resets','account_id']]) {
    result[table] = (await pool.query('SELECT * FROM '+table+' ORDER BY '+key)).rows
  }
  result.columns = (await pool.query(`SELECT table_name,column_name,data_type,is_nullable,column_default
    FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position`)).rows
  result.constraints = (await pool.query(`SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid)
    FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY conname`)).rows
  result.indexes = (await pool.query("SELECT indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY indexname")).rows
  return JSON.stringify(result)
}

function httpBindings(app) {
  const bindings = {}
  const wireInputs = new Set([RouteParamtypes.BODY, RouteParamtypes.QUERY, RouteParamtypes.PARAM])
  for (const module of app.get(ModulesContainer).values()) {
    for (const {metatype:controller} of module.controllers.values()) {
      const prefix = Reflect.getMetadata(PATH_METADATA, controller)
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = controller.prototype[name]
        const verb = Reflect.getMetadata(METHOD_METADATA, handler)
        if (verb === undefined) continue
        const route = RequestMethod[verb]+' '+path.posix.join('/',prefix,Reflect.getMetadata(PATH_METADATA,handler))
        const args = Reflect.getMetadata(ROUTE_ARGS_METADATA,controller,name) ?? {}
        const inputs = Object.entries(args).flatMap(([key,parameter]) => {
          const type = Number(key.split(':')[0])
          return wireInputs.has(type) ? [RouteParamtypes[type]+' '+(parameter.data ?? '*')] : []
        })
        bindings[route] = {inputs:inputs.sort(),headers:Reflect.getMetadata(HEADERS_METADATA,handler) ?? []}
      }
    }
  }
  return bindings
}

async function run() {
  const host = new Pool()
  const name = 'eatclean_upgrade_' + randomUUID().replaceAll('-', '')
  await host.query('CREATE DATABASE '+name)
  process.env.PGDATABASE = name
  process.env.ENABLE_PAYMENT_SIMULATION = 'true'
  const pool = new Pool()
  let app
  try {
    mock.timers.enable({apis:['Date'],now:Date.now()})
    app = await start(original.AppModule)
    const originalBindings = httpBindings(app)
    assert.equal(Object.keys(originalBindings).length, 87)
    const url = await app.getUrl()
    async function seed(route, body, token) {
      const result = await request(url, route, body ? 'POST' : 'GET', token, body)
      assert.ok(result.status < 300, route + ' returned ' + result.status)
      return result.data
    }
    const register = email => seed('/auth/register',{email,full_name:'Compatibility',phone:'0900000000',password:randomUUID()})
    const customer = await register('legacy@example.test')
    const staff = await register('staff@example.test')
    const user = customer.access_token, admin = staff.access_token
    await pool.query("UPDATE accounts SET state=jsonb_set(state,'{role,code}','\"ADMIN\"') WHERE id=$1",[staff.user.id])
    await pool.query("UPDATE accounts SET state=state || jsonb_build_object('legacy_extension',42) WHERE id=$1",[customer.user.id])
    await pool.query("INSERT INTO password_resets(account_id,token_hash,expires_at) VALUES($1,$2,now()+interval '10 minutes')",[customer.user.id,randomUUID()])
    const catalog = await seed('/catalog')
    const zone = catalog.delivery_zones[0].id, pkg = catalog.packages[0]
    const dish = catalog.weekly_menus[0].days[0].items[0].dish
    const days = buildFiveDaySchedule(toIsoDate(getMinSelectableDeliveryDate()),catalog.weekly_menus)
    const items = days.flatMap(d=>pkg.meal_slots.flatMap(slot=>Array.from({length:slot.dish_count},(_,i)=>({
      day_sequence:d.day_sequence,meal_slot:slot.meal_slot,slot_index:i+1,item_type:'DISH',dish_id:dish.id,quantity:1
    }))))
    await seed('/account/addresses',{recipient_name:'Test',phone:'123',address_line:'Test',delivery_zone_id:zone,is_default:true},user)
    await seed('/consultations',{topic:'Legacy',question:'Saved question'},user)
    await seed('/tdee/calculate',{birth_date:'1995-02-10',height_cm:170,weight_kg:70,gender:'MALE',goal:'MAINTAIN',activity_level:'MODERATE',taste_preference:'BALANCED',allergen_ids:[]},user)
    await seed('/admin/suppliers',{name:'Existing supplier'},admin)
    const order = await seed('/orders',{package_id:pkg.id,delivery_zone_id:zone,ship_to_name:'Test',ship_to_address:'Test',ship_to_phone:'123',custom_count:0,delivery_dates:days.map(d=>d.delivery_date),items},user)
    const code = order.order.order_code
    await seed('/payments/'+code+'/simulate-paid',{},user)
    const day = '?delivery_date='+days[0].delivery_date
    const probes = [
      ...['/health','/catalog','/packages?featured=true','/delivery-zones','/add-on-products','/shipping/quote?delivery_zone_id='+zone,'/tdee/bootstrap','/auth/reset-password','/auth/me','/account/overview'].map(route=>[route]),
      ...['/auth/me','/account/overview','/account/allergies','/tdee/bootstrap','/orders/me','/orders/'+code,'/orders/'+code+'/checkout','/support-cases/me','/support-cases/eligible-deliveries','/consultations/me'].map(route=>[route,'GET',user]),
      ...['dashboard'+day,'planning'+day,'production-packing'+day,'delivery-dispatch'+day,'procurement-inventory','catalog-system','orders','consultations','support-cases','refunds'].map(route=>['/admin/'+route,'GET',admin]),
      ['/admin/dashboard'+day,'GET',user],['/orders/'+code,'GET',admin],['/orders/me','GET','expired'],
      ['/auth/login','POST',undefined,{email:'missing@example.test',password:'unknown'}],
      ['/admin/dishes/'+dish.id+'/recipe','PUT',user,{recipe_items:[]}],
    ]
    const before = []
    let protectedRoutes = 0
    for (const controller of Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, original.AppModule)) {
      const prefix = Reflect.getMetadata(PATH_METADATA, controller)
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = controller.prototype[name]
        const verb = Reflect.getMetadata(METHOD_METADATA, handler)
        if (verb === undefined) continue
        const route = path.posix.join('/', prefix, Reflect.getMetadata(PATH_METADATA, handler))
        if (!route.startsWith('/admin/') && !route.startsWith('/webhooks/')) continue
        const method = RequestMethod[verb], target = route.replace(/:\w+/g,'example')
        for (const token of [undefined,user]) {
          const args = [target, method, token, method === 'GET' ? undefined : {}]
          const result = await request(url, ...args)
          assert.equal(result.status, token ? 403 : 401, route)
          probes.push(args)
        }
        protectedRoutes++
      }
    }
    for (const args of probes) before.push(await request(url, ...args))
    await app.close()
    app = undefined
    const saved = await databaseSnapshot(pool)
    app = await start(AppModule)
    assert.deepEqual(httpBindings(app), originalBindings)
    assert.ok(saved === await databaseSnapshot(pool), 'Startup altered existing rows, constraints, columns or indexes')
    const modules = [...app.get(ModulesContainer).values()]
    assert.equal(modules.filter(module=>module.providers.has(DatabaseService)).length, 1)
    const registry = app.get(SchedulerRegistry)
    assert.equal(registry.getCronJobs().size, 0)
    assert.equal(registry.getIntervals().length, 0)
    assert.equal(registry.getTimeouts().length, 0)
    const nextUrl = await app.getUrl()
    for (const [i,args] of probes.entries()) {
      const after = await request(nextUrl, ...args)
      assert.deepEqual(after, before[i], args[0])
    }
    const update = await request(nextUrl,'/consultations','POST',user,{topic:'Upgrade',question:'Can I still write?'})
    assert.equal(update.status,201)
    const {rows:[{state}]} = await pool.query('SELECT state FROM accounts WHERE id=$1',[customer.user.id])
    assert.equal(state.legacy_extension, 42)
    assert.equal(state.orders[0].order.order_code, code)
    assert.equal(state.consultations.length,2)
    console.log('PASS: historical schema, four populated tables, existing sessions, one pool, scheduler, post-upgrade write and '+probes.length+' equivalent HTTP responses including guest/customer denial on '+protectedRoutes+' staff routes')
  } finally {
    mock.timers.reset()
    if (app) await app.close()
    await pool.end()
    await host.query('DROP DATABASE '+name)
    await host.end()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
