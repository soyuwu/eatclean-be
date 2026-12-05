import { TypeOrmModule } from '@nestjs/typeorm'
import * as entities from '../database/account.entities'
import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { AccountRepository } from './account.repository'
import { AccountService } from './account.service'

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), DatabaseModule],
  providers: [AccountService, AccountRepository],
  exports: [AccountService, AccountRepository],
})
export class AccountStoreModule {}
