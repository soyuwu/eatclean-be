import { Body, Controller, Get, Headers, Param, Patch, Post } from '@nestjs/common'
import type { SubmitReviewRequest } from './detail'
import { OrdersService } from './orders.service'
import type { CreateOrderRequest } from './types'

@Controller()
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @Post('orders')
  create(@Headers('authorization') h: string, @Body() b: CreateOrderRequest) {
    return this.service.create(h, b)
  }

  @Get('orders/me')
  list(@Headers('authorization') h: string) {
    return this.service.list(h)
  }

  @Get('orders/:code/checkout')
  checkout(@Headers('authorization') h: string, @Param('code') code: string) {
    return this.service.checkout(h, code)
  }

  @Get('orders/:code')
  get(@Headers('authorization') h: string, @Param('code') code: string) {
    return this.service.get(h, code)
  }

  @Patch('orders/:code/delivery-schedule')
  reschedule(
    @Headers('authorization') h: string,
    @Param('code') code: string,
    @Body('start_delivery_date') start: string,
  ) {
    return this.service.reschedule(h, code, start)
  }

  @Post('payments/:code/simulate-paid')
  paid(@Headers('authorization') h: string, @Param('code') code: string) {
    return this.service.paid(h, code)
  }

  @Post('payments/:code/expire')
  expire(@Headers('authorization') h: string, @Param('code') code: string) {
    return this.service.expire(h, code)
  }

  @Post('orders/:code/payment-link')
  renew(@Headers('authorization') h: string, @Param('code') code: string) {
    return this.service.renew(h, code)
  }

  @Post('orders/:code/cancel')
  cancel(
    @Headers('authorization') h: string,
    @Param('code') code: string,
    @Body()
    b: {
      reason?: string
      refund_bank_bin?: string
      refund_account_no?: string
      refund_account_name?: string
    },
  ) {
    return this.service.cancel(h, code, b)
  }

  @Post('reviews')
  review(@Headers('authorization') h: string, @Body() b: SubmitReviewRequest) {
    return this.service.review(h, b)
  }
}
