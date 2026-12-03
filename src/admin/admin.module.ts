import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { OperationsModule } from '../operations/operations.module'
import { AdminCatalogController } from './admin-catalog.controller'
import { AdminCatalogService } from './admin-catalog.service'
import { CareController } from './care.controller'
import { CareService } from './care.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  imports: [AuthModule, OperationsModule],
  controllers: [UsersController, AdminCatalogController, CareController],
  providers: [UsersService, CareService, AdminCatalogService],
})
export class AdminModule {}
