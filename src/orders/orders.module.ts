import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/orders.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { OrdersController } from './orders.controller'
import { OrdersService } from './orders.service'

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), AccountStoreModule, CatalogModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
