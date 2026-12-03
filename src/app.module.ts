import { Module } from '@nestjs/common'
import { ScheduleModule } from '@nestjs/schedule'
import { AccountModule } from './account/account.module'
import { AdminModule } from './admin/admin.module'
import { FulfillmentModule } from './admin/fulfillment.module'
import { InventoryModule } from './admin/inventory.module'
import { CatalogModule } from './catalog/catalog.module'
import { DashboardModule } from './dashboard.module'
import { HealthModule } from './health.module'
import { OrdersModule } from './orders/orders.module'
import { SupportModule } from './support/support.module'
import { SurveyModule } from './survey/survey.module'

@Module({
  imports: [
    ScheduleModule.forRoot(),
    CatalogModule,
    AccountModule,
    SurveyModule,
    OrdersModule,
    SupportModule,
    InventoryModule,
    FulfillmentModule,
    AdminModule,
    DashboardModule,
    HealthModule,
  ],
})
export class AppModule {}
