const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { DataSource } = require('typeorm')
const { databaseOptions } = require('../dist/database/data-source')
const { requireIsolatedDatabase } = require('../dist/database/isolation')
const { seed } = require('../dist/database/seed')

async function withIsolatedDatabase(run) {
  assert.equal(process.env.NODE_ENV, 'test')
  assert.ok(
    ['127.0.0.1', 'localhost', '::1'].includes(process.env.PGHOST),
    'A loopback test server is required',
  )
  assert.match(process.env.PGDATABASE ?? '', /^eatclean_[a-z0-9_]+_test$/)
  const original = process.env.PGDATABASE
  const host = new DataSource(databaseOptions())
  const name = 'eatclean_' + randomUUID().replaceAll('-', '') + '_test'
  await host.initialize()
  let created = false
  try {
    await requireIsolatedDatabase(host.manager)
    await host.query('CREATE DATABASE ' + name)
    created = true
    await host.query('COMMENT ON DATABASE ' + name + " IS 'EatClean isolated fixture'")
    process.env.PGDATABASE = name
    const source = new DataSource(databaseOptions())
    await source.initialize()
    try {
      await source.runMigrations()
      const anchor = new Date()
      await seed(source, anchor)
      const counts = () =>
        source.query(
          'SELECT (SELECT count(*) FROM roles)::int AS roles, (SELECT count(*) FROM packages)::int AS packages, (SELECT count(*) FROM weekly_menus)::int AS weeks, (SELECT count(*) FROM menu_items)::int AS items',
        )
      const originalCounts = await counts()
      assert.deepEqual(originalCounts, [{ roles: 6, packages: 9, weeks: 4, items: 60 }])
      await seed(source, anchor)
      assert.deepEqual(await counts(), originalCounts)
      assert.deepEqual((await source.driver.createSchemaBuilder().log()).upQueries, [])
      assert.equal(source.options.synchronize, false)
    } finally {
      await source.destroy()
    }
    await run()
  } finally {
    process.env.PGDATABASE = original
    try {
      if (created) await host.query('DROP DATABASE ' + name)
    } finally {
      await host.destroy()
    }
  }
}
module.exports = { withIsolatedDatabase }
