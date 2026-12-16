const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {DataSource} = require('typeorm')
const {withIsolatedDatabase} = require('./isolated-database.cjs')
const {NestFactory} = require('@nestjs/core')
const path = require('node:path')
const {AppModule} = require(path.resolve('dist/app.module'))
const {DatabaseService} = require(path.resolve('dist/database.service'))
const {buildFiveDaySchedule, getMinSelectableDeliveryDate, toIsoDate} = require(path.resolve('dist/catalog/schedule'))

async function run() {
  process.env.ENABLE_PAYMENT_SIMULATION = 'true'
  process.env.ENABLE_CARRIER_SIMULATION = 'true'
  let app
  try {
    app = await NestFactory.create(AppModule, {logger:false})
    await app.listen(0,'127.0.0.1')
    const url = await app.getUrl()
    let calls = 0
    async function api(token, route, method = 'GET', body, status) {
      const r = await fetch(url + route, {method,headers:{'content-type':'application/json',authorization:token?'Bearer '+token:''},body:JSON.stringify(body)})
      const text = await r.text()
      assert.ok(status ? r.status === status : r.ok, method+' '+route+' '+r.status+' '+text.slice(0,400))
      calls++
      return text ? JSON.parse(text) : undefined
    }
    const roles = {}
    for(const role of ['CUSTOMER','ADMIN','WAREHOUSE','KITCHEN','PACKER','CSKH']){
      const session = await api('', '/auth/register','POST',{email:role+'@example.test',password:randomUUID(),full_name:role,phone:'0900000000'})
      if(role!=='CUSTOMER') await app.get(DataSource).query('UPDATE users SET role_id=$1 WHERE id=$2',[role.toLowerCase(),session.user.id])
      roles[role]=session.access_token
    }
    const {CUSTOMER:user,ADMIN:admin,WAREHOUSE:warehouse,KITCHEN:kitchen,PACKER:packer,CSKH:care}=roles
    assert.deepEqual(await api('', '/health'), {status:'ok', database:'up'})
    assert.equal(await api('', '/auth/me'), null)
    assert.equal(await api('invalid', '/account/overview'), null)
    assert.deepEqual(await api('invalid', '/account/allergies'), [])
    await api('', '/orders/me', 'GET', undefined, 401)
    await api('invalid', '/orders/me', 'GET', undefined, 401)
    const credentials = {email:'session@example.test', full_name:'Session', phone:'0900000000', password:randomUUID()}
    const session = await api('', '/auth/register', 'POST', credentials)
    assert.match(session.access_token, /^[0-9a-f]{64}$/)
    const pool = app.get(DataSource)
    await pool.query("UPDATE sessions SET expires_at=now()-interval '1 second' WHERE account_id=$1", [session.user.id])
    await api(session.access_token, '/orders/me', 'GET', undefined, 401)
    const login = await api('', '/auth/login', 'POST', credentials)
    assert.equal((await api(login.access_token, '/auth/me')).user.id, session.user.id)
    await api(login.access_token, '/auth/logout', 'POST', undefined, 204)
    await api(login.access_token, '/orders/me', 'GET', undefined, 401)
    const locked = await api('', '/auth/login', 'POST', credentials)
    await pool.query("UPDATE users SET status='LOCKED' WHERE id=$1", [session.user.id])
    await api(locked.access_token, '/orders/me', 'GET', undefined, 401)
    await api('', '/auth/login', 'POST', credentials, 401)
    await api('', '/admin/catalog-system', 'GET', undefined, 401)
    await api('invalid', '/admin/catalog-system', 'GET', undefined, 401)
    const resetUser = {...credentials,email:'reset@example.test'}
    const beforeReset = await api('', '/auth/register', 'POST', resetUser)
    const resetToken = require('node:crypto').randomBytes(32).toString('hex')
    const tokenHash = require('node:crypto').createHash('sha256').update(resetToken).digest('hex')
    await pool.query("INSERT INTO password_resets(account_id,token_hash,expires_at) VALUES($1,$2,now()+interval '20 minutes')", [beforeReset.user.id, tokenHash])
    const newPassword = randomUUID()
    await api('', '/auth/reset-password', 'POST', {password:newPassword,token:resetToken})
    await api('', '/auth/reset-password', 'POST', {password:newPassword,token:resetToken}, 400)
    await api(beforeReset.access_token, '/orders/me', 'GET', undefined, 401)
    await api('', '/auth/login', 'POST', resetUser, 401)
    await api('', '/auth/login', 'POST', {...resetUser,password:newPassword})
    const catalog=await api('', '/catalog')
    const pkg=catalog.packages[0], dish=catalog.weekly_menus[0].days[0].items[0].dish
    const days=buildFiveDaySchedule(toIsoDate(getMinSelectableDeliveryDate()),catalog.weekly_menus)
    const date=days[0].delivery_date
    for(const route of ['dashboard','planning','production-packing','delivery-dispatch','procurement-inventory','catalog-system','orders','support-cases','refunds','consultations']){
      const routeUrl='/admin/'+route+'?delivery_date='+date
      await api(user,routeUrl,'GET',undefined,403)
      await api(admin,routeUrl)
    }
    const items=days.flatMap(d=>pkg.meal_slots.flatMap(s=>Array.from({length:s.dish_count},(_,i)=>({day_sequence:d.day_sequence,meal_slot:s.meal_slot,slot_index:i+1,item_type:'DISH',dish_id:dish.id,quantity:1}))))
    const order=await api(user,'/orders','POST',{package_id:pkg.id,delivery_zone_id:catalog.delivery_zones[0].id,ship_to_name:'Test',ship_to_address:'Test',ship_to_phone:'0900000000',custom_count:0,delivery_dates:days.map(d=>d.delivery_date),items})
    const code=order.order.order_code
    const malformedOrder = {...order.order, delivery_dates:days.map(d=>d.delivery_date), items:[null]}
    await api(user, '/orders', 'POST', malformedOrder, 400)
    await api('', '/orders', 'POST', malformedOrder, 401)
    await api(user, '/orders/'+code+'/delivery-schedule', 'PATCH', {start_delivery_date:'2026-02-30'}, 400)
    await api(admin, '/admin/dishes/'+dish.id+'/recipe', 'PUT', {recipe_items:[null]}, 400)
    await api(user, '/admin/dishes/'+dish.id+'/recipe', 'PUT', {recipe_items:[null]}, 403)
    await api('', '/auth/register', 'POST', {...credentials,full_name:5}, 400)
    await api('', '/auth/login', 'POST', {email:5,password:5}, 401)
    await api(warehouse, '/orders/'+code, 'GET', undefined, 404)
    const quoted=await api('', '/shipping/quote?delivery_zone_id='+catalog.delivery_zones[0].id)
    assert.equal(order.payment.amount,pkg.price+quoted.total_delivery_fee)
    assert.equal(order.order_items.reduce((n,i)=>n+i.unit_price*i.quantity,0),pkg.price)
    await api(user,'/payments/'+code+'/expire','POST')
    await api(user,'/payments/'+code+'/simulate-paid','POST',undefined,409)
    await api(user,'/orders/'+code+'/payment-link','POST')
    const paid=await Promise.all([1,2].map(()=>api(user,'/payments/'+code+'/simulate-paid','POST')))
    assert.ok(paid[0].payment.transaction_ref)
    assert.equal(paid[0].payment.transaction_ref,paid[1].payment.transaction_ref)
    const scheduled=await api(user,'/orders/'+code+'/delivery-schedule','PATCH',{start_delivery_date:date})
    assert.deepEqual(scheduled.deliveries.map(d=>d.delivery_date),days.map(d=>d.delivery_date))
    assert.ok(scheduled.order.rescheduled_at)
    assert.ok(scheduled.deliveries.every(d => d.shipment === null))
    // Verify the PostgreSQL selection rule without retaining synthetic shipment history.
    const {loadCustomerShipments}=require('../dist/orders/shipment.repository')
    const rollbackShipments=new Error('rollback shipment selection fixture')
    await assert.rejects(pool.transaction(async manager=>{
      const deliveryId=scheduled.deliveries[0].id
      const common={order_delivery_id:deliveryId,carrier_id:'simulation',fee:18000,is_simulated:true}
      await manager.insert('shipments',[
        {...common,id:'selection-active',tracking_code:'SIM-selection-active',status:'BOOKED',is_active:true,booked_at:'2026-12-01T00:00:00Z'},
        {...common,id:'selection-a',tracking_code:'SIM-selection-a',status:'CANCELLED',is_active:null,booked_at:'2026-12-02T00:00:00Z'},
        {...common,id:'selection-z',tracking_code:'SIM-selection-z',status:'FAILED',is_active:null,booked_at:'2026-12-02T00:00:00Z'},
      ])
      let found=await loadCustomerShipments(manager,scheduled.deliveries.map(d=>d.id))
      assert.equal(found.get(deliveryId).id,'selection-active','active takes precedence over newer inactive shipments')
      assert.equal(found.get(deliveryId).carrier_code,'SIMULATED')
      assert.equal(found.get(deliveryId).is_active,true)
      assert.equal(found.get(deliveryId).fee,18000)
      assert.equal(found.has(scheduled.deliveries[1].id),false)
      await manager.update('shipments','selection-active',{is_active:null})
      found=await loadCustomerShipments(manager,[deliveryId])
      assert.equal(found.get(deliveryId).id,'selection-z','latest booking wins with deterministic ID tie-break')
      assert.equal(found.get(deliveryId).status,'FAILED')
      assert.equal(found.get(deliveryId).is_active,null)
      throw rollbackShipments
    }),error=>error===rollbackShipments)
    const bank={refund_bank_bin:'TEST',refund_account_name:'TEST',refund_account_no:'000000'}
    const [addon]=await api('', '/add-on-products')
    const extraItems=[...items,{item_type:'ADDON',add_on_product_id:addon.id,day_sequence:1,meal_slot:pkg.meal_slots[0].meal_slot,quantity:2,unit_price:1}]
    const extra=await api(user,'/orders','POST',{package_id:pkg.id,delivery_zone_id:catalog.delivery_zones[0].id,ship_to_name:'Test',
      ship_to_address:'Test',ship_to_phone:'0900000000',custom_count:0,delivery_dates:days.map(d=>d.delivery_date),items:extraItems})
    assert.equal(extra.payment.amount,order.payment.amount+2*addon.price)
    await api(user,'/payments/'+extra.order.order_code+'/simulate-paid','POST')
    await api(care,'/admin/orders/'+extra.order.id+'/cancel','POST',{reason:'Test cancellation',...bank})
    const customerOrder=await api(user,'/orders','POST',{...extra.order,delivery_dates:days.map(d=>d.delivery_date),items:extraItems})
    const customerCode=customerOrder.order.order_code
    const unpaidOrder=await api(user,'/orders','POST',{...extra.order,delivery_dates:days.map(d=>d.delivery_date),items:extraItems})
    const cancelled=await api(user,'/orders/'+unpaidOrder.order.order_code+'/cancel','POST',{})
    assert.equal(cancelled.order.status,'CANCELLED')
    assert.equal(cancelled.payment.status,'CANCELLED')
    await api(user,'/orders/'+unpaidOrder.order.order_code+'/cancel','POST',{})
    await api(user,'/payments/'+customerCode+'/simulate-paid','POST')
    await Promise.all([1,2].map(()=>api(user,'/orders/'+customerCode+'/cancel','POST',bank)))
    const cancelCases=(await api(user,'/support-cases/me')).filter(c=>c.order_code===customerCode)
    assert.equal(cancelCases.length,1)
    await api(care,'/admin/support-cases/'+cancelCases[0].id+'/resolve','POST',{decision:'ACCEPT_REFUND'})
    const customerRefund=(await api(care,'/admin/refunds')).find(f=>f.order_code===customerCode)
    assert.equal(customerRefund.amount,customerOrder.payment.amount)
    for (const token of [care, warehouse, kitchen, packer, user])
      for (const action of ['approve', 'reject', 'retry', 'reconcile'])
        await api(token,'/admin/refunds/'+customerRefund.id+'/'+action,'POST',{},403)
    await api(admin,'/admin/refunds/'+customerRefund.id+'/approve','POST')
    await api(admin,'/admin/refunds/'+customerRefund.id+'/reconcile','POST')
    await api(admin,'/admin/planning/cutoff','POST',{delivery_date:date},409)
    const managedDish=(await api(admin,'/admin/catalog-system')).dishes.find(d=>d.id===dish.id)
    await api(admin,'/admin/dishes/'+dish.id,'PUT',{...managedDish,shelf_life_days:3})
    await api(admin,'/admin/dishes/'+dish.id+'/recipe','PUT',{recipe_items:[{ingredient_id:'rice',ingredient_name:'Rice',unit:'kg',qty_per_portion:0.1}]})
    await api(admin,'/admin/suppliers','POST',{name:'Test supplier'})
    const cutoff=await api(admin,'/admin/planning/cutoff','POST',{delivery_date:date})
    assert.equal(cutoff.plan.status,'LOCKED')
    await api(user,'/orders','POST',{...order.order,delivery_dates:days.map(d=>d.delivery_date),items},409)
    assert.equal((await api(admin,'/admin/planning/cutoff','POST',{delivery_date:date})).idempotent_skipped,true)
    const inv=()=>api(warehouse,'/admin/procurement-inventory')
    const [po]=(await inv()).purchase_orders
    assert.equal(po.items.length,1)
    assert.equal(po.pricing_status,'MISSING_PRICE')
    assert.equal(po.estimated_total_vnd,null)
    await api(admin,'/admin/purchase-orders/'+po.id+'/approve','POST',{},409)
    const prices={items:po.items.map(i=>({purchase_order_item_id:i.id,unit_price:100}))}
    await api(warehouse,'/admin/purchase-orders/'+po.id+'/prices','PATCH',prices,403)
    await api(admin,'/admin/purchase-orders/'+po.id+'/prices','PATCH',{items:[null]},400)
    const quotedPo=await api(admin,'/admin/purchase-orders/'+po.id+'/prices','PATCH',prices)
    assert.equal(quotedPo.pricing_status,'PRICED')
    await api(admin,'/admin/purchase-orders/'+po.id+'/approve','POST')
    await api(admin,'/admin/purchase-orders/'+po.id+'/prices','PATCH',prices,409)
    await api(warehouse,'/admin/purchase-orders/'+po.id+'/send','POST')
    await api(warehouse,'/admin/purchase-orders/'+po.id+'/receive','POST',{items:[null]},400)
    await api(warehouse,'/admin/purchase-orders/'+po.id+'/receive','POST',{is_partial:false,items:po.items.map(i=>({purchase_order_item_id:i.id,received_qty:i.ordered_qty,lot_code:'TEST',expiry_date:'2099-01-01'}))})
    const prod=await api(warehouse,'/admin/production-packing?delivery_date='+date)
    const planned=(await api(admin,'/admin/planning?delivery_date='+date))
    assert.equal(planned.draft_purchase_orders[0].status,'RECEIVED')
    assert.equal(planned.draft_purchase_orders[0].estimated_total_vnd,quotedPo.estimated_total_vnd)
    assert.equal(planned.bom_waste_pct,0)
    const dashboard=await api(admin,'/admin/dashboard?delivery_date='+date)
    assert.equal(dashboard.kpi.food_cost_pct,null)
    assert.equal(dashboard.kpi_status.food_cost_pct,'NOT_IMPLEMENTED')
    const [lot]=(await inv()).inventory_lots
    const beforeIssue = await inv()
    await api(warehouse,'/admin/inventory/issue-fefo','POST',{inventory_lot_id:lot.id,production_batch_id:'missing',qty:0.01},409)
    assert.deepEqual(await inv(), beforeIssue)
    for(const b of prod.batches){
      const qty=Number((b.portion_factor*b.planned_portions*0.1).toFixed(3))
      assert.equal(b.material_requirements.length,1)
      await api(kitchen,'/admin/production-batches/'+b.id+'/qc','POST',{core_temp_c:4,qc_note:'No materials'},409)
      await api(warehouse,'/admin/inventory/issue-fefo','POST',{inventory_lot_id:lot.id,production_batch_id:b.id,qty:qty/2})
      await api(kitchen,'/admin/production-batches/'+b.id+'/qc','POST',{core_temp_c:4,qc_note:'Missing materials'},409)
      await api(warehouse,'/admin/inventory/issue-fefo','POST',{inventory_lot_id:lot.id,production_batch_id:b.id,qty:qty/2})
    }
    // Editing a recipe after cutoff must not rewrite the batch's material requirements.
    await api(admin,'/admin/dishes/'+dish.id+'/recipe','PUT',{recipe_items:[{ingredient_id:'rice',ingredient_name:'Rice',unit:'kg',qty_per_portion:1}]})
    const productionTimers=require('node:test').mock.timers
    const deliveryTime=Date.parse(date+'T12:00:00+07:00')
    const [bag]=prod.packings
    productionTimers.enable({apis:['Date'],now:deliveryTime-5*86400000})
    try {
      for(const b of prod.batches){
        const early=await api(kitchen,'/admin/production-batches/'+b.id+'/qc','POST',{core_temp_c:4,qc_note:'Too early'},409)
        assert.equal(early.code,'BATCH_EXPIRY_BEFORE_DELIVERY')
        const saved=await pool.manager.findOneByOrFail('production_batches',{id:b.id})
        assert.equal(saved.cooked_at,null)
        assert.equal(saved.status,'IN_PROGRESS')
      }
      productionTimers.setTime(deliveryTime-3*86400000)
      for(const b of prod.batches){
        const result=await api(kitchen,'/admin/production-batches/'+b.id+'/qc','POST',{core_temp_c:6,qc_note:'Cooling'})
        assert.equal(result.passed,false)
        const first=await pool.manager.findOneByOrFail('production_batches',{id:b.id})
        assert.ok(first.cooked_at)
        b.original_cooked_at=first.cooked_at
      }
      productionTimers.setTime(deliveryTime-2*86400000)
      for(const b of prod.batches){
        await Promise.all([1,2].map(()=>api(kitchen,'/admin/production-batches/'+b.id+'/qc','POST',{core_temp_c:4,qc_note:'Cooled'})))
        const saved=await pool.manager.findOneByOrFail('production_batches',{id:b.id})
        assert.equal(saved.cooked_at,b.original_cooked_at)
        assert.equal(saved.expiry_date,date)
        assert.notEqual(saved.qc_checked_at,saved.cooked_at)
        await Promise.all([1,2].map(()=>api(kitchen,'/admin/production-batches/'+b.id+'/portioned','POST')))
        await api(kitchen,'/admin/production-batches/'+b.id+'/qc','POST',{core_temp_c:4,qc_note:'Already portioned'},409)
      }
      productionTimers.setTime(deliveryTime)
      await api(admin,'/admin/dishes/'+dish.id+'/recipe','PUT',{recipe_items:[{ingredient_id:'rice',ingredient_name:'Rice',unit:'kg',qty_per_portion:0.1}]})
      for(const i of bag.items)await api(packer,'/admin/packings/'+bag.id+'/items/'+i.id,'PATCH',{mode:'CHECK'})
      await api(packer,'/admin/packings/'+bag.id+'/complete','POST',{cold_storage_slot_id:prod.cold_storage_slots[0].id})
      const dispatch=async()=>(await api(warehouse,'/admin/delivery-dispatch?delivery_date='+date)).records[0]
      const priorShipment=(await dispatch()).shipment_id
      await api(warehouse,'/webhooks/carrier/simulate','POST',{order_delivery_id:bag.order_delivery_id,event:'CANCELLED'})
      const replacement=await dispatch()
      assert.notEqual(replacement.shipment_id,priorShipment)
      assert.equal(replacement.events[0].shipment_id,priorShipment)
      assert.equal((await pool.manager.findOneByOrFail('shipments',{id:priorShipment})).is_active,null)
      const customerShipment=(await api(user,'/orders/'+code)).deliveries.find(d=>d.id===bag.order_delivery_id).shipment
      assert.equal(customerShipment.id,replacement.shipment_id)
      assert.equal(customerShipment.carrier_code,'SIMULATED')
      assert.equal(customerShipment.is_active,true)
      assert.equal(customerShipment.tracking_code,replacement.tracking_code)
      const listedOrder=(await api(user,'/orders/me')).find(r=>r.order.order_code===code)
      assert.deepEqual(listedOrder.deliveries.find(d=>d.id===bag.order_delivery_id).shipment,customerShipment)
      await api(warehouse,'/admin/deliveries/'+bag.order_delivery_id+'/retry-book','POST',{},204)
      for(const event of ['PICKED_UP','DELIVERED'])await api(warehouse,'/webhooks/carrier/simulate','POST',{order_delivery_id:bag.order_delivery_id,event})
      assert.equal((await api(user,'/orders/'+code)).deliveries[0].status,'DELIVERED')
      assert.equal((await api(user,'/orders/'+code)).deliveries[0].shipment.status,'DELIVERED')
    } finally { productionTimers.reset() }
    const ticket=await api(user,'/consultations','POST',{topic:'Test',question:'Test consultation'})
    await api(care,'/admin/consultations/'+ticket.id+'/reply','POST',{reply:'Test reply'})
    assert.equal((await api(user,'/consultations/me'))[0].reply,'Test reply')
    const caseId=(await api(user,'/support-cases/me'))[0]?.id
    assert.ok(caseId)
    // Use a second, still-cancellable order to exercise the refund workflow.
    const refund=(await api(care,'/admin/refunds')).find(f=>f.order_code===extra.order.order_code)
    assert.equal(refund.amount,extra.payment.amount)
    assert.equal(refund.status,'PENDING')
    await api(admin,'/admin/refunds/'+refund.id+'/approve','POST')
    await api(admin,'/admin/refunds/'+refund.id+'/reconcile','POST')
    assert.equal((await api(user,'/support-cases/me')).find(c=>c.order_code===extra.order.order_code).refunds[0].status,'SUCCEEDED')
    const timers=require('node:test').mock.timers
    timers.enable({apis:['Date'],now:Date.parse(date+'T12:00:00+07:00')})
    try {
      const [delivery]=await api(user,'/support-cases/eligible-deliveries')
      assert.equal(delivery.order_delivery_id,bag.order_delivery_id)
      const [item,otherItem]=delivery.items
      const claim={...bank,order_delivery_id:delivery.order_delivery_id,order_id:delivery.order_id,
        description:'Damaged meal',reason_code:'DAMAGED',image_url:'data:image/png;base64,AA==',
        items:[{order_item_id:item.order_item_id,quantity:1,unit_price:99999999}]}
      await api(user,'/support-cases/complaints','POST',{...claim,items:[{order_item_id:item.order_item_id,quantity:item.max_quantity+1}]},400)
      const complaint=await api(user,'/support-cases/complaints','POST',claim)
      assert.equal(complaint.estimated_refund_amount,item.unit_price)
      await api(user,'/support-cases/complaints','POST',claim,409)
      const resolve='/admin/support-cases/'+complaint.id+'/resolve'
      await api(user,resolve,'POST',{decision:'ACCEPT_REFUND'},403)
      await Promise.all([1,2].map(()=>api(care,resolve,'POST',{decision:'ACCEPT_REFUND'})))
      const refunds=(await api(care,'/admin/refunds')).filter(f=>f.support_case_id===complaint.id)
      assert.equal(refunds.length,1)
      const partial=refunds[0]
      const path='/admin/refunds/'+partial.id
      await api(user,'/support-cases/'+complaint.id+'/refund-account','PUT',{...bank,refund_account_no:'123456'})
      const approvals=await Promise.all([1,2].map(()=>api(admin,path+'/approve','POST')))
      assert.ok(approvals[0].payos_payout_id)
      assert.equal(approvals[0].account_no,'123456')
      assert.equal(approvals[0].payos_payout_id,approvals[1].payos_payout_id)
      await api(user,'/support-cases/'+complaint.id+'/refund-account','PUT',bank,409)
      await Promise.all([1,2].map(()=>api(admin,path+'/reconcile','POST')))
      const settled=(await api(user,'/support-cases/me')).find(c=>c.id===complaint.id)
      assert.equal(settled.status,'RESOLVED')
      assert.equal(settled.refunds[0].amount,item.unit_price)
      await api(user,'/support-cases/complaints','POST',claim,400)
      if(otherItem){
        const rejected=await api(user,'/support-cases/complaints','POST',{...claim,items:[{order_item_id:otherItem.order_item_id,quantity:1}]})
        await api(care,'/admin/support-cases/'+rejected.id+'/resolve','POST',{decision:'REJECT_COMPLAINT'})
        const customerCase=(await api(user,'/support-cases/me')).find(c=>c.id===rejected.id)
        assert.equal(customerCase.status,'REJECTED')
        assert.equal(customerCase.refunds.length,0)
      }
      // Historical overlapping requests must still respect the remaining payment balance.
      const legacy={id:randomUUID(),refunds:[{id:randomUUID()}]}
      await pool.transaction(async m=>{
        const original=await m.findOneByOrFail('support_cases',{id:settled.id})
        await m.insert('support_cases',{...original,id:legacy.id,case_code:'TEST-'+legacy.id,status:'OPEN',resolved_at:null})
        await m.insert('refunds',{...settled.refunds[0],id:legacy.refunds[0].id,refund_code:'TEST-'+legacy.id,support_case_id:legacy.id,status:'PENDING',amount:order.payment.amount,payos_payout_id:null})
      })
      await api(admin,'/admin/refunds/'+legacy.refunds[0].id+'/approve','POST',undefined,409)
      assert.equal((await api(care,'/admin/refunds')).find(f=>f.id===legacy.refunds[0].id).status,'PENDING')
    } finally { timers.reset() }
    await require('./relational-checks.cjs').relationalChecks(api,roles,pool,catalog,order,extra,bag,days)
    await require('./migration-round2.cjs').migrationRound2Checks(pool)
    const stateForUser=async()=>(await pool.query('SELECT full_name FROM users WHERE id=$1',[session.user.id]))[0]
    const beforeRollback=await stateForUser()
    const original=await inv()
    await assert.rejects(app.get(DatabaseService).operationsTransaction(async manager=>{
      await manager.update('suppliers',original.suppliers[0].id,{name:'forced rollback'})
      await manager.update('users',session.user.id,{full_name:'forced rollback'})
      throw new Error('forced rollback')
    }),/forced rollback/)
    assert.deepEqual(await inv(),original)
    assert.deepEqual(await stateForUser(),beforeRollback)
    const topics = ['Concurrent A','Concurrent B']
    await Promise.all(topics.map(topic => api(user,'/consultations','POST',{topic,question:'Question'})))
    const tickets = await api(user,'/consultations/me')
    assert.ok(topics.every(topic => tickets.filter(t=>t.topic===topic).length===1))
    await Promise.all(topics.map(name => api(admin,'/admin/suppliers','POST',{name})))
    const suppliers = (await inv()).suppliers
    assert.ok(topics.every(name => suppliers.filter(s=>s.name===name).length===1))
    assert.equal(pool.driver.master.waitingCount, 0)
    assert.equal(pool.driver.master.idleCount, pool.driver.master.totalCount)
    console.log('PASS: '+calls+' HTTP checks, including authorization, cutoff, procurement, QC, packing, delivery and consultation')
  } finally {
    if(app)await app.close()
  }
}
withIsolatedDatabase(run).catch(e=>{console.error(e);process.exitCode=1})
