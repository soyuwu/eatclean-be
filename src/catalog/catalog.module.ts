import { DatabaseModule } from '../database.module'
import { CatalogRepository } from './catalog.repository'
import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/catalog.entities'
import { Module } from '@nestjs/common'
import { CatalogController } from './catalog.controller'
import { CatalogService } from './catalog.service'

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), DatabaseModule],
  controllers: [CatalogController],
  providers: [CatalogRepository, CatalogService],
  exports: [CatalogRepository, CatalogService],
})
export class CatalogModule {}
