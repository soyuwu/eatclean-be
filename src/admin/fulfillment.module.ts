import { Module } from '@nestjs/common'
import { OperationsModule } from '../operations/operations.module'
import { FulfillmentController } from './fulfillment.controller'
import { FulfillmentService } from './fulfillment.service'

@Module({
  imports: [OperationsModule],
  controllers: [FulfillmentController],
  providers: [FulfillmentService],
})
export class FulfillmentModule {}
