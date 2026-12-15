import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { MailModule } from '../mail/mail.module'
import { WebhooksController } from './webhooks.controller'
import { WebhooksRepository } from './webhooks.repository'
import { WebhooksService } from './webhooks.service'

@Module({
  imports: [DatabaseModule, MailModule],
  controllers: [WebhooksController],
  providers: [WebhooksRepository, WebhooksService],
})
export class WebhooksModule {}
