import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common'
import { CurrentUser, Roles, type Principal } from '../auth/authorization'
import { CareService, type Bank } from './care.service'

@Controller('admin')
export class CareController {
  constructor(private readonly service: CareService) {}

  @Roles('ADMIN', 'CSKH')
  @Get('orders')
  orders() {
    return this.service.orders()
  }

  @Roles('ADMIN', 'CSKH')
  @Get('consultations')
  consultations() {
    return this.service.consultations()
  }

  @Roles('ADMIN', 'CSKH')
  @Get('support-cases')
  cases() {
    return this.service.cases()
  }

  @Roles('ADMIN', 'CSKH')
  @Get('refunds')
  refunds() {
    return this.service.refunds()
  }

  @Roles('CSKH')
  @Post('consultations/:id/reply')
  reply(@CurrentUser() principal: Principal, @Param('id') id: string, @Body('reply') reply: string) {
    return this.service.reply(principal, id, reply)
  }

  @Roles('CSKH')
  @Post('orders/:id/cancel')
  cancel(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() b: Bank & { reason: string }) {
    return this.service.cancel(principal, id, b)
  }

  @Roles('CSKH')
  @Put('support-cases/:id/refund-account')
  bank(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() b: Bank) {
    return this.service.bank(principal, id, b)
  }

  @Roles('CSKH')
  @Post('support-cases/:id/resolve')
  resolve(
    @CurrentUser() principal: Principal,
    @Param('id') id: string,
    @Body()
    b: Bank & {
      decision: string
      delivery_failed_reason?: 'CARRIER_FAULT' | 'KITCHEN_FAULT' | 'CUSTOMER_ABSENT'
    },
  ) {
    return this.service.resolve(principal, id, b)
  }

  @Roles('ADMIN')
  @Post('refunds/:id/:action')
  refund(
    @CurrentUser() principal: Principal,
    @Param('id') id: string,
    @Param('action') action: string,
    @Body('reason') reason?: string,
  ) {
    return this.service.refund(principal, id, action, reason)
  }
}
