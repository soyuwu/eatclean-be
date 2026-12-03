import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { OrdersController } from './orders.controller'
import { OrdersService } from './orders.service'

@Module({
  imports: [AccountStoreModule, CatalogModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
