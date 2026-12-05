import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/fulfillment.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { AuthModule } from '../auth/auth.module'
import { DatabaseModule } from '../database.module'
import { FulfillmentRepository } from './production.repository'
import { FulfillmentController } from './fulfillment.controller'
import { FulfillmentService } from './fulfillment.service'

@Module({
  imports: [
    TypeOrmModule.forFeature(Object.values(entities)),
    AccountStoreModule,
    AuthModule,
    DatabaseModule,
  ],
  controllers: [FulfillmentController],
  providers: [FulfillmentRepository, FulfillmentService],
})
export class FulfillmentModule {}
