import type { AdminCatalogSystemData } from '../admin/catalog-types'
import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common'
import { AccountService } from '../account/account.service'
import { DatabaseService } from '../database.service'
import type { RoleCode } from '../account/types'
import type { ProcurementInventoryData } from '../admin/inventory-types'
import type { ProductionPackingData } from '../admin/production-types'
import type { DispatchDeliveryRecord } from '../admin/dispatch-types'
import type { PlanningBomResponse } from '../admin/planning-types'
import type { PoolClient } from 'pg'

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
export class OperationsService implements OnModuleInit {
  constructor(readonly db: DatabaseService, private readonly accounts: AccountService) {}
  async onModuleInit() {
    await this.db.pool.query('CREATE TABLE IF NOT EXISTS operations (id integer PRIMARY KEY, data jsonb NOT NULL)')
    const initial: Operations = {inventory:{suppliers:[],purchase_orders:[],stock_movements:[],inventory_lots:[]},
      production:{},dispatch:{},plans:{},recipes:{}}
    await this.db.pool.query('INSERT INTO operations VALUES (1,$1) ON CONFLICT DO NOTHING',[initial])
  }

  async authorize(header: string, roles: RoleCode[]) {
    return this.accounts.access(header, account => {
      if (!roles.includes(account.role.code)) throw new ForbiddenException()
      return account.user.id
    })
  }

  async read(): Promise<Operations> {
    return (await this.db.pool.query('SELECT data FROM operations WHERE id=1')).rows[0].data
  }

  async update<T>(action: (data: Operations, client: PoolClient) => T | Promise<T>): Promise<T> {
    const client = await this.db.pool.connect()
    try {
      await client.query('BEGIN')
      const {rows} = await client.query('SELECT data FROM operations WHERE id=1 FOR UPDATE')
      const result = await action(rows[0].data, client)
      await client.query('UPDATE operations SET data=$1 WHERE id=1',[rows[0].data])
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally { client.release() }
  }
}
