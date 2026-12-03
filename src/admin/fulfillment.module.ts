import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { OperationsModule } from '../operations/operations.module'
import { FulfillmentController } from './fulfillment.controller'
import { FulfillmentService } from './fulfillment.service'

@Module({
  imports: [AuthModule, OperationsModule],
  controllers: [FulfillmentController],
  providers: [FulfillmentService],
})
export class FulfillmentModule {}
