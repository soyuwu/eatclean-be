import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { OrdersController } from './orders.controller'

@Module({
  imports: [AccountStoreModule, CatalogModule],
  controllers: [OrdersController],
})
export class OrdersModule {}
