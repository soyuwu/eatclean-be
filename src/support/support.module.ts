import { Module } from '@nestjs/common'
import { AccountStoreModule } from '../account/account-store.module'
import { SupportController } from './support.controller'
import { SupportService } from './support.service'

@Module({
  imports: [AccountStoreModule],
  controllers: [SupportController],
  providers: [SupportService],
})
export class SupportModule {}
