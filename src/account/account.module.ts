import { Module } from '@nestjs/common'
import { CatalogModule } from '../catalog/catalog.module'
import { AccountProfileService } from './account-profile.service'
import { AccountStoreModule } from './account-store.module'
import { AccountController } from './account.controller'

@Module({
  imports: [AccountStoreModule, CatalogModule],
  controllers: [AccountController],
  providers: [AccountProfileService],
})
export class AccountModule {}
