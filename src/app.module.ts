import { AuthModule } from './auth/auth.module'
import { Module } from '@nestjs/common'
import { ScheduleModule } from '@nestjs/schedule'
import { AccountModule } from './account/account.module'
import { AdminModule } from './admin/admin.module'
import { FulfillmentModule } from './fulfillment/fulfillment.module'
import { InventoryModule } from './inventory/inventory.module'
import { CatalogModule } from './catalog/catalog.module'
import { DashboardModule } from './dashboard/dashboard.module'
import { HealthModule } from './health/health.module'
import { OrdersModule } from './orders/orders.module'
import { SupportModule } from './support/support.module'
import { SurveyModule } from './survey/survey.module'
import { WebhooksModule } from './webhooks/webhooks.module'

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuthModule,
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
    WebhooksModule,
  ],
})
export class AppModule {}
