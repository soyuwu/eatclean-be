import { Module } from '@nestjs/common'
import { AccountStoreModule } from './account/account-store.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'
import { DatabaseModule } from './database.module'
import { OperationsModule } from './operations/operations.module'

@Module({
  imports: [DatabaseModule, AccountStoreModule, OperationsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
