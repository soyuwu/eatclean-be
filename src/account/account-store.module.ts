import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { AccountRepository } from './account.repository'
import { AccountService } from './account.service'

@Module({
  imports: [DatabaseModule],
  providers: [AccountService, AccountRepository],
  exports: [AccountService, AccountRepository],
})
export class AccountStoreModule {}
