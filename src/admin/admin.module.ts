import { Module } from '@nestjs/common'
import { OperationsModule } from '../operations/operations.module'
import { DatabaseModule } from '../database.module'
import { UsersController, PasswordController } from './users.controller'
import { AdminCatalogController } from './admin-catalog.controller'
import { CareController } from './care.controller'

@Module({
  imports: [OperationsModule, DatabaseModule],
  controllers: [UsersController, PasswordController, AdminCatalogController, CareController],
})
export class AdminModule {}
