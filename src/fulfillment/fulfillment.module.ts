import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { AuthModule } from '../auth/auth.module'
import { OperationsModule } from '../operations/operations.module'
import { FulfillmentController } from './fulfillment.controller'
import { FulfillmentService } from './fulfillment.service'

@Module({
  imports: [AccountStoreModule, AuthModule, OperationsModule],
  controllers: [FulfillmentController],
  providers: [FulfillmentService],
})
export class FulfillmentModule {}
