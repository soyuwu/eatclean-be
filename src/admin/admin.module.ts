import { DatabaseModule } from '../database.module'
import { CatalogModule } from '../catalog/catalog.module'
import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/admin.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { AuthModule } from '../auth/auth.module'
import { AdminCatalogController } from './admin-catalog.controller'
import { AdminCatalogService } from './admin-catalog.service'
import { CareController } from './care.controller'
import { CareService } from './care.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  imports: [
    DatabaseModule,
    CatalogModule,
    TypeOrmModule.forFeature(Object.values(entities)),
    AccountStoreModule,
    AuthModule,
  ],
  controllers: [UsersController, AdminCatalogController, CareController],
  providers: [UsersService, CareService, AdminCatalogService],
})
export class AdminModule {}
