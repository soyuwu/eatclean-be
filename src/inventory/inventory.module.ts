import { DatabaseModule } from '../database.module'
import { InventoryRepository } from './inventory.repository'
import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/inventory.entities'
import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InventoryController } from './inventory.controller'
import { InventoryService } from './inventory.service'

@Module({
  imports: [DatabaseModule, TypeOrmModule.forFeature(Object.values(entities)), AuthModule],
  controllers: [InventoryController],
  providers: [InventoryRepository, InventoryService],
})
export class InventoryModule {}
