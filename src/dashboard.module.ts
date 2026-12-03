import { Module } from '@nestjs/common'
import { AuthModule } from './auth/auth.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'
import { DatabaseModule } from './database.module'
import { OperationsModule } from './operations/operations.module'

@Module({
  imports: [AuthModule, DatabaseModule, OperationsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
