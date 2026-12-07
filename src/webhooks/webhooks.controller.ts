import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common'
import { WebhooksService } from './webhooks.service'

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly service: WebhooksService) {}

  @Post('sepay')
  @HttpCode(200)
  receiveSepay(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    this.service.verifyAuthorization(authorization)
    return this.service.receiveSepay(body)
  }
}
