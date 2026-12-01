import { CareController } from './admin/care.controller'
import { FulfillmentController } from './admin/fulfillment.controller'
import { UsersController, PasswordController } from './admin/users.controller'
import {AdminCatalogController} from './admin/admin-catalog.controller'
import { InventoryController } from './admin/inventory.controller'
import { OperationsService } from './admin/operations.service'
import { DashboardController } from './dashboard.controller';
import { SupportController } from './support/support.controller';
import { OrdersController } from './orders/orders.controller';
import { AccountController } from './account/account.controller';
import { AccountService } from './account/account.service';
import { CatalogController } from './catalog/catalog.controller';
import { CatalogService } from './catalog/catalog.service';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { DatabaseService } from './database.service';
import { HealthController } from './health.controller';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [CareController, FulfillmentController, UsersController, PasswordController, AdminCatalogController, InventoryController, DashboardController, HealthController, CatalogController, AccountController, OrdersController, SupportController],
  providers: [OperationsService, DatabaseService, CatalogService, AccountService],
})
export class AppModule {}








