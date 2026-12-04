import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { AuthModule } from '../auth/auth.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'
import { OperationsModule } from '../operations/operations.module'

@Module({
  imports: [AccountStoreModule, AuthModule, OperationsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
