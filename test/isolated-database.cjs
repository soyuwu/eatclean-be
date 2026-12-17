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
      const productionSeedRollback = new Error('production seed regression rollback')
      const originalNodeEnv = process.env.NODE_ENV
      process.env.NODE_ENV = 'production'
      try {
        await assert.rejects(source.transaction(async manager => {
          const nested = { transaction: work => manager.transaction(work) }
          await seed(nested, anchor)
          assert.equal(await manager.count('roles'), 6)
          assert.equal(await manager.count('packages'), 9)
          assert.equal(await manager.count('recipe_items'), 0)
          const menus = await manager.find('weekly_menus')
          assert.equal(menus.length, 4)
          assert.ok(menus.every(m => m.published_at === null))
          throw productionSeedRollback
        }), error => error === productionSeedRollback)
      } finally {
        process.env.NODE_ENV = originalNodeEnv
      }
      await seed(source, anchor)
      const counts = () =>
        source.query(
          'SELECT (SELECT count(*) FROM roles)::int AS roles, (SELECT count(*) FROM packages)::int AS packages, (SELECT count(*) FROM weekly_menus)::int AS weeks, (SELECT count(*) FROM menu_items)::int AS items',
        )
      const originalCounts = await counts()
      assert.deepEqual(originalCounts, [{ roles: 6, packages: 9, weeks: 4, items: 60 }])
      await seed(source, anchor)
      assert.deepEqual(await counts(), originalCounts)
      const recipeCounts = await source.query(
        'SELECT dish_id, count(*)::int AS lines FROM recipe_items GROUP BY dish_id ORDER BY dish_id',
      )
      assert.equal(recipeCounts.length, 8)
      assert.ok(recipeCounts.every(r => r.lines > 0))
      assert.deepEqual(await source.query(`SELECT m.id FROM weekly_menus m
        JOIN menu_items mi ON mi.weekly_menu_id=m.id JOIN dishes d ON d.id=mi.dish_id
        WHERE m.published_at IS NOT NULL AND (d.kcal<=0 OR
          (d.protein_g<=0 AND d.carb_g<=0 AND d.fat_g<=0) OR
          NOT EXISTS (SELECT 1 FROM recipe_items r WHERE r.dish_id=d.id))`), [])
      const [edited] = await source.query('SELECT id,qty_per_portion FROM recipe_items ORDER BY id LIMIT 1')
      await source.manager.update('recipe_items', edited.id, { qty_per_portion: 0.123 })
      const missingDish = recipeCounts[1].dish_id
      await source.manager.delete('recipe_items', { dish_id: missingDish })
      await seed(source, anchor)
      const [preserved] = await source.query('SELECT qty_per_portion FROM recipe_items WHERE id=$1', [edited.id])
      assert.equal(Number(preserved.qty_per_portion), 0.123, 'seed must preserve an edited recipe')
      assert.deepEqual(await source.query(
        'SELECT dish_id, count(*)::int AS lines FROM recipe_items GROUP BY dish_id ORDER BY dish_id',
      ), recipeCounts, 'seed must repair missing legacy recipes without duplicating lines')
      await source.manager.update('recipe_items', edited.id, { qty_per_portion: edited.qty_per_portion })
      // Exercise edited legacy data in a rollback-only transaction, preserving the workflow fixture.
      const rollback = new Error('seed regression rollback')
      await assert.rejects(source.transaction(async manager => {
        const nested = { transaction: work => manager.transaction(work) }
        const renamedId = recipeCounts[0].dish_id
        await manager.update('dishes', renamedId, { name: 'Operator recipe pending' })
        await manager.delete('recipe_items', { dish_id: renamedId })
        await manager.query('DELETE FROM menu_items')
        await manager.query('DELETE FROM weekly_menus')
        await seed(nested, anchor)
        assert.equal(await manager.countBy('recipe_items', { dish_id: renamedId }), 0)
        assert.equal((await manager.findOneByOrFail('dishes', { id: renamedId })).name, 'Operator recipe pending')
        const draftMenus = await manager.find('weekly_menus')
        assert.equal(draftMenus.length, 4)
        assert.ok(draftMenus.every(m => m.published_at === null), 'incomplete menus must remain drafts')
        throw rollback
      }), error => error === rollback)
      await assert.rejects(source.transaction(async manager => {
        const nested = { transaction: work => manager.transaction(work) }
        const [line] = await manager.query('SELECT * FROM recipe_items ORDER BY id LIMIT 1')
        await manager.update('ingredients', line.ingredient_id, { unit: 'g' })
        await manager.delete('recipe_items', { dish_id: line.dish_id })
        await assert.rejects(seed(nested, anchor), /existing unit is g/)
        assert.equal(await manager.countBy('recipe_items', { dish_id: line.dish_id }), 0, 'failed seed must roll back all recipe lines')
        throw rollback
      }), error => error === rollback)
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
