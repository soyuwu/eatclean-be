import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { DatabaseModule } from '../database.module'
import { OperationsService } from './operations.service'

@Module({
  imports: [DatabaseModule, AccountStoreModule],
  providers: [OperationsService],
  exports: [OperationsService],
})
export class OperationsModule {}
