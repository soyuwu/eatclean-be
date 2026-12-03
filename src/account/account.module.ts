import { Module } from '@nestjs/common'
import { AccountStoreModule } from './account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { AccountController } from './account.controller'

@Module({
  imports: [AccountStoreModule, CatalogModule],
  controllers: [AccountController],
})
export class AccountModule {}
