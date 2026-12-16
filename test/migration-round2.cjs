const assert = require('node:assert/strict')
const { ProductionQualityRequirements1797400000000 } = require('../dist/database/migrations/1797400000000-ProductionQualityRequirements')

async function migrationRound2Checks(pool) {
  const runner = pool.createQueryRunner()
  await runner.connect()
  await runner.startTransaction()
  try {
    const before = await runner.query('SELECT id,status,cooked_at,expiry_date FROM production_batches ORDER BY id')
    assert.ok(before.length)
    const migration = new ProductionQualityRequirements1797400000000()
    // Simulate upgrading a populated pre-Round-2 schema in a rollback-only transaction.
    await migration.down(runner)
    await migration.up(runner)
    assert.deepEqual(await runner.query('SELECT id,status,cooked_at,expiry_date FROM production_batches ORDER BY id'), before)
    assert.deepEqual(await runner.query(`SELECT b.id FROM production_batches b
      WHERE EXISTS (SELECT 1 FROM recipe_items r WHERE r.dish_id=b.dish_id)
      AND NOT EXISTS (SELECT 1 FROM production_batch_requirements r WHERE r.production_batch_id=b.id)`), [])
    const [snapshot] = await runner.query('SELECT * FROM production_batch_requirements LIMIT 1')
    assert.ok(Number(snapshot.required_qty) > 0)
    assert.deepEqual(await runner.query('SELECT id FROM production_batches WHERE qc_checked_at IS NOT NULL'), [])
  } finally {
    await runner.rollbackTransaction()
    await runner.release()
  }
  console.log('PASS: populated legacy migration preserves cooking dates, expiry and statuses; recipe snapshots backfilled')
}

module.exports = { migrationRound2Checks }
