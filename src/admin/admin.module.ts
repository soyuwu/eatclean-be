import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { OperationsModule } from '../operations/operations.module'
import { AdminCatalogController } from './admin-catalog.controller'
import { AdminCatalogService } from './admin-catalog.service'
import { CareController } from './care.controller'
import { CareService } from './care.service'
import { PasswordController,UsersController } from './users.controller'
import { PasswordService,UsersService } from './users.service'

@Module({
  imports: [OperationsModule, DatabaseModule],
  controllers: [UsersController, PasswordController, AdminCatalogController, CareController],
  providers: [UsersService, PasswordService, CareService, AdminCatalogService],
})
export class AdminModule {}
