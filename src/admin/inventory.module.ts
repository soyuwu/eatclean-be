import { Module } from '@nestjs/common'
import { OperationsModule } from '../operations/operations.module'
import { InventoryController } from './inventory.controller'
import { InventoryService } from './inventory.service'

@Module({
  imports: [OperationsModule],
  controllers: [InventoryController],
  providers: [InventoryService],
})
export class InventoryModule {}
