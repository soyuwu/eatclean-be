import { Injectable, OnModuleInit } from '@nestjs/common'
import type { PoolClient } from 'pg'
import type { AdminCatalogSystemData } from '../admin/catalog-types'
import type { DispatchDeliveryRecord } from '../fulfillment/dispatch-types'
import type { ProcurementInventoryData } from '../inventory/inventory-types'
import type { PlanningBomResponse } from '../dashboard/planning-types'
import type { ProductionPackingData } from '../fulfillment/production-types'
import { DatabaseService } from '../database.service'

export interface RecipeLine {
  ingredient_id: string
  ingredient_name: string
  unit: string
  qty_per_portion: number
}
export interface Operations {
  catalog?: AdminCatalogSystemData
  inventory: ProcurementInventoryData
  production: Record<string, ProductionPackingData>
  dispatch: Record<string, DispatchDeliveryRecord[]>
  plans: Record<string, PlanningBomResponse>
  recipes: Record<string, RecipeLine[]>
}

@Injectable()
export class OperationsRepository implements OnModuleInit {
  constructor(private readonly db: DatabaseService) {}
  async onModuleInit() {
    await this.db.pool.query(
      'CREATE TABLE IF NOT EXISTS operations (id integer PRIMARY KEY, data jsonb NOT NULL)',
    )
    const initial: Operations = {
      inventory: { suppliers: [], purchase_orders: [], stock_movements: [], inventory_lots: [] },
      production: {},
      dispatch: {},
      plans: {},
      recipes: {},
    }
    await this.db.pool.query('INSERT INTO operations VALUES (1,$1) ON CONFLICT DO NOTHING', [initial])
  }

  async read(): Promise<Operations> {
    return (await this.db.pool.query('SELECT data FROM operations WHERE id=1')).rows[0].data
  }

  async update<T>(action: (data: Operations, client: PoolClient) => T | Promise<T>): Promise<T> {
    return this.db.transaction(async (client) => {
      const { rows } = await client.query('SELECT data FROM operations WHERE id=1 FOR UPDATE')
      const result = await action(rows[0].data, client)
      await client.query('UPDATE operations SET data=$1 WHERE id=1', [rows[0].data])
      return result
    })
  }
}
