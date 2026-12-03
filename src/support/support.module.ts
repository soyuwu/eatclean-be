import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { SupportController } from './support.controller'

@Module({
  imports: [AccountStoreModule],
  controllers: [SupportController],
})
export class SupportModule {}
