import { Body,Controller,Get,Headers,Param,Post,Put } from '@nestjs/common'
import { CareService,type Bank } from './care.service'

@Controller('admin')
export class CareController {
  constructor(private readonly service: CareService) {}

  @Get('orders')
  orders(@Headers('authorization') h:string) {
    return this.service.orders(h)
  }

  @Get('consultations')
  consultations(@Headers('authorization') h:string) {
    return this.service.consultations(h)
  }

  @Get('support-cases')
  cases(@Headers('authorization') h:string) {
    return this.service.cases(h)
  }

  @Get('refunds')
  refunds(@Headers('authorization') h:string) {
    return this.service.refunds(h)
  }

  @Post('consultations/:id/reply')
  reply(@Headers('authorization') h:string, @Param('id') id:string, @Body('reply') reply:string) {
    return this.service.reply(h, id, reply)
  }

  @Post('orders/:id/cancel')
  cancel(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:Bank&{reason:string}) {
    return this.service.cancel(h, id, b)
  }

  @Put('support-cases/:id/refund-account')
  bank(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:Bank) {
    return this.service.bank(h, id, b)
  }

  @Post('support-cases/:id/resolve')
  resolve(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:Bank&{decision:string;delivery_failed_reason?:'CARRIER_FAULT'|'KITCHEN_FAULT'|'CUSTOMER_ABSENT'}) {
    return this.service.resolve(h, id, b)
  }

  @Post('refunds/:id/:action')
  refund(@Headers('authorization') h:string, @Param('id') id:string, @Param('action') action:string, @Body('reason') reason?:string) {
    return this.service.refund(h, id, action, reason)
  }
}
