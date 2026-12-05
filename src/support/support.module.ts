import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/support.entities'
import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { SupportController } from './support.controller'
import { SupportService } from './support.service'

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), AccountStoreModule],
  controllers: [SupportController],
  providers: [SupportService],
})
export class SupportModule {}
