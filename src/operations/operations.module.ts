import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { AccountStoreModule } from '../account/account-store.module'
import { OperationsService } from './operations.service'

@Module({
  imports: [DatabaseModule, AccountStoreModule],
  providers: [OperationsService],
  exports: [OperationsService],
})
export class OperationsModule {}
