import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { OperationsModule } from '../operations/operations.module'
import { InventoryController } from './inventory.controller'
import { InventoryService } from './inventory.service'

@Module({
  imports: [AuthModule, OperationsModule],
  controllers: [InventoryController],
  providers: [InventoryService],
})
export class InventoryModule {}
