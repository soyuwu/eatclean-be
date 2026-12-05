import { DatabaseModule } from '../database.module'
import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/dashboard.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { AuthModule } from '../auth/auth.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'

@Module({
  imports: [
    DatabaseModule,
    TypeOrmModule.forFeature(Object.values(entities)),
    AccountStoreModule,
    AuthModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
