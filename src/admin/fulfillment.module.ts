import { Module } from '@nestjs/common'
import { OperationsModule } from '../operations/operations.module'
import { FulfillmentController } from './fulfillment.controller'

@Module({
  imports: [OperationsModule],
  controllers: [FulfillmentController],
})
export class FulfillmentModule {}
