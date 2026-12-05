import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/survey.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { CatalogModule } from '../catalog/catalog.module'
import { SurveyController } from './survey.controller'
import { SurveyService } from './survey.service'

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), AccountStoreModule, CatalogModule],
  controllers: [SurveyController],
  providers: [SurveyService],
})
export class SurveyModule {}
