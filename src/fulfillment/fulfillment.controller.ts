import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'
import { CurrentUser, Roles, type Principal } from '../auth/authorization'
import type { SimulatedWebhookEvent } from './dispatch-types'
import { FulfillmentService } from './fulfillment.service'

@Controller()
export class FulfillmentController {
  constructor(private readonly service: FulfillmentService) {}

  @Roles('ADMIN', 'PACKER', 'KITCHEN', 'WAREHOUSE')
  @Get('admin/production-packing')
  production(@Query('delivery_date') date: string) {
    return this.service.production(date)
  }

  @Roles('KITCHEN')
  @Post('admin/production-batches/:id/qc')
  qc(@Param('id') id: string, @Body() input: { core_temp_c: number; qc_note: string }) {
    return this.service.qc(id, input)
  }

  @Roles('KITCHEN')
  @Post('admin/production-batches/:id/portioned')
  @HttpCode(204)
  portion(@Param('id') id: string) {
    return this.service.portion(id)
  }

  @Roles('PACKER')
  @Patch('admin/packings/:id/items/:item')
  @HttpCode(204)
  check(@Param('id') id: string, @Param('item') item: string, @Body('mode') mode: string) {
    return this.service.check(id, item, mode)
  }

  @Roles('PACKER')
  @Post('admin/packings/:id/complete')
  @HttpCode(204)
  complete(
    @CurrentUser() principal: Principal,
    @Param('id') id: string,
    @Body('cold_storage_slot_id') slotId: string,
  ) {
    return this.service.complete(principal, id, slotId)
  }

  @Roles('ADMIN', 'CSKH', 'WAREHOUSE')
  @Get('admin/delivery-dispatch')
  dispatch(@Query('delivery_date') date: string) {
    return this.service.dispatch(date)
  }

  @Roles('ADMIN', 'WAREHOUSE')
  @Post('admin/deliveries/:id/retry-book')
  @HttpCode(204)
  retry(@Param('id') id: string) {
    return this.service.retry(id)
  }

  @Roles('ADMIN', 'WAREHOUSE')
  @Post('webhooks/carrier/simulate')
  event(@Body() b: { order_delivery_id: string; event: SimulatedWebhookEvent }) {
    return this.service.event(b)
  }
}
