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
  const catalog = new CatalogService({read: async () => ({})})
  const [zone] = await catalog.getZones()
  const quote = await catalog.quote(zone.id)
  assert.equal(quote.total_delivery_fee, quote.delivery_fee_per_day * 5)
  await assert.rejects(catalog.quote('absent-zone'), error => error.getStatus() === 404)
})

test('optional session reads return guest data while storage failures propagate', async () => {
  const accounts = new AccountService({withSession: async () => { throw new Error('storage unavailable') }})
  assert.equal(await accounts.readOptional(undefined, () => 'private', 'guest'), 'guest')
  assert.equal(await accounts.readOptional('wrong-format', () => 'private', 'guest'), 'guest')
  await assert.rejects(accounts.readOptional('Bearer opaque', () => 'private', 'guest'), /storage unavailable/)
})
