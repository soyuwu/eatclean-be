import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { SurveyController } from './survey.controller'

@Module({
  imports: [AccountStoreModule, CatalogModule],
  controllers: [SurveyController],
})
export class SurveyModule {}
