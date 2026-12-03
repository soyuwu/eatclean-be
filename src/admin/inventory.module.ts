import { Module } from '@nestjs/common'
import { OperationsModule } from '../operations/operations.module'
import { InventoryController } from './inventory.controller'

@Module({
  imports: [OperationsModule],
  controllers: [InventoryController],
})
export class InventoryModule {}
