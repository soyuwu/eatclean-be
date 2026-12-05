const assert = require('node:assert/strict')
const test = require('node:test')
const { getMinSelectableDeliveryDate, buildFiveDaySchedule, toIsoDate } = require('../dist/catalog/schedule')
const { CatalogService } = require('../dist/catalog/catalog.service')
const { AccountService } = require('../dist/account/account.service')

test('the first delivery skips the weekend and a five-day package crosses weeks', () => {
  assert.equal(toIsoDate(getMinSelectableDeliveryDate(new Date(2026, 11, 3))), '2026-12-07')
  const schedule = buildFiveDaySchedule('2026-12-04', [{week_start_date:'2026-11-30', published_at:'published'}])
  assert.deepEqual(schedule.map(day => day.delivery_date), ['2026-12-04','2026-12-07','2026-12-08','2026-12-09','2026-12-10'])
  assert.deepEqual(schedule.map(day => day.is_menu_published), [true,false,false,false,false])
})

test('public pricing uses current zones and five daily shipping charges', async () => {
  const {buildCatalog}=require('../dist/catalog/seed')
  const base=buildCatalog()
  const catalog = new CatalogService({read:async()=>({...base,weekly_menus:[],dishes:[],add_on_products:[]}),allergens:async()=>base.allergens,fee:async id=>id===base.delivery_zones[0].id?18000:undefined})
  const [zone] = await catalog.getZones()
  const quote = await catalog.quote(zone.id)
  assert.equal(quote.total_delivery_fee, quote.delivery_fee_per_day * 5)
  await assert.rejects(catalog.quote('absent-zone'), error => error.getStatus() === 404)
})

test('optional session reads return guest data while storage failures propagate', async () => {
  const accounts = new AccountService({withSession: async () => { throw new Error('storage unavailable') }})
  assert.equal(await accounts.readOptional('identity',undefined, () => 'private', 'guest'), 'guest')
  assert.equal(await accounts.readOptional('identity','wrong-format', () => 'private', 'guest'), 'guest')
  await assert.rejects(accounts.readOptional('identity','Bearer opaque', () => 'private', 'guest'), /storage unavailable/)
})

test('password reset sends a fragment token, stores its digest and removes it if delivery fails', async t => {
  const {createHash} = require('node:crypto')
  const mail = require('nodemailer')
  const {PasswordService} = require('../dist/auth/password.service')
  const config = {SMTP_HOST:'mail.example.test', MAIL_FROM:'reset@example.test', PUBLIC_API_URL:'https://example.test/api'}
  const saved = Object.fromEntries(Object.keys(config).map(key=>[key,process.env[key]]))
  Object.assign(process.env, config)
  t.after(() => {
    for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  let issued, discarded, message, fail = false
  t.mock.method(mail, 'createTransport', () => ({sendMail: async input => {
    message = input
    if (fail) throw new Error('test transport unavailable')
  }}))
  const service = new PasswordService({
    issue:async (email,digest) => {issued = digest; return {rowCount:email==='customer@example.test'?1:0}},
    discard:async digest => {discarded = digest},
  })
  const result = await service.request(' Customer@example.test ')
  assert.equal(result.email, 'customer@example.test')
  const token = message.text.match(/https:\/\/example\.test\/api\/auth\/reset-password#([0-9a-f]{64})$/)?.[1]
  assert.ok(token)
  assert.equal(createHash('sha256').update(token).digest('hex'), issued)
  message = undefined
  const unknown = await service.request('unknown@example.test')
  assert.equal(unknown.message, result.message)
  assert.equal(message, undefined)
  fail = true
  await assert.rejects(service.request('customer@example.test'), error=>error.getStatus()===503)
  assert.equal(discarded, issued)
})
