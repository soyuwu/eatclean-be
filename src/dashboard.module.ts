import { Module } from '@nestjs/common'
import { DatabaseModule } from './database.module'
import { AccountStoreModule } from './account/account-store.module'
import { OperationsModule } from './operations/operations.module'
import { DashboardController } from './dashboard.controller'

@Module({
  imports: [DatabaseModule, AccountStoreModule, OperationsModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
