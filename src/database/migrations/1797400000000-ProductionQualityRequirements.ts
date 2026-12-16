import type { MigrationInterface, QueryRunner } from 'typeorm'

export class ProductionQualityRequirements1797400000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE production_batches ADD COLUMN qc_checked_at timestamptz`)
    await runner.query(`CREATE TABLE production_batch_requirements (
      id text PRIMARY KEY,
      production_batch_id text NOT NULL,
      ingredient_id text NOT NULL,
      required_qty numeric NOT NULL,
      CONSTRAINT uq_production_batch_requirements_1 UNIQUE (production_batch_id, ingredient_id),
      CONSTRAINT ck_production_batch_requirements_1 CHECK (required_qty > 0),
      CONSTRAINT fk_batch_requirements_batch FOREIGN KEY (production_batch_id)
        REFERENCES production_batches(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      CONSTRAINT fk_batch_requirements_ingredient FOREIGN KEY (ingredient_id)
        REFERENCES ingredients(id) ON UPDATE CASCADE ON DELETE RESTRICT
    )`)
    // Legacy plans have no recipe snapshot. Capture the current recipe once without
    // rewriting cooking dates, expiry dates or QC results; operators must review it.
    await runner.query(`INSERT INTO production_batch_requirements
      (id, production_batch_id, ingredient_id, required_qty)
      SELECT b.id || ':' || r.ingredient_id, b.id, r.ingredient_id,
        sum(r.qty_per_portion * b.portion_factor * b.planned_portions)
      FROM production_batches b JOIN recipe_items r ON r.dish_id=b.dish_id
      GROUP BY b.id,r.ingredient_id`)
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE production_batch_requirements')
    await runner.query('ALTER TABLE production_batches DROP COLUMN qc_checked_at')
  }
}
