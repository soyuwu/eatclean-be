import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common'
import { WebhooksService } from './webhooks.service'

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly service: WebhooksService) {}

  @Post('sepay')
  @HttpCode(200)
  receiveSepay(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    return this.service.receiveSepay(authorization, body)
  }
}
