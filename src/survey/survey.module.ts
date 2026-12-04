import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { SurveyController } from './survey.controller'
import { SurveyService } from './survey.service'

@Module({
  imports: [AccountStoreModule, CatalogModule],
  controllers: [SurveyController],
  providers: [SurveyService],
})
export class SurveyModule {}
