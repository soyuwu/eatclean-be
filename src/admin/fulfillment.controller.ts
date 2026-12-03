import { Body,Controller,Get,Headers,HttpCode,Param,Patch,Post,Query } from '@nestjs/common'
import type { SimulatedWebhookEvent } from './dispatch-types'
import { FulfillmentService } from './fulfillment.service'

@Controller()
export class FulfillmentController {
  constructor(private readonly service: FulfillmentService) {}

  @Get('admin/production-packing')
  production(@Headers('authorization') h:string, @Query('delivery_date') date:string) {
    return this.service.production(h, date)
  }

  @Post('admin/production-batches/:id/qc')
  qc(@Headers('authorization') h:string, @Param('id') id:string, @Body() input:{core_temp_c:number;qc_note:string}) {
    return this.service.qc(h, id, input)
  }

  @Post('admin/production-batches/:id/portioned')
  @HttpCode(204)
  portion(@Headers('authorization') h:string, @Param('id') id:string) {
    return this.service.portion(h, id)
  }

  @Patch('admin/packings/:id/items/:item')
  @HttpCode(204)
  check(@Headers('authorization') h:string, @Param('id') id:string, @Param('item') item:string, @Body('mode') mode:string) {
    return this.service.check(h, id, item, mode)
  }

  @Post('admin/packings/:id/complete')
  @HttpCode(204)
  complete(@Headers('authorization') h:string, @Param('id') id:string, @Body('cold_storage_slot_id') slotId:string) {
    return this.service.complete(h, id, slotId)
  }

  @Get('admin/delivery-dispatch')
  dispatch(@Headers('authorization') h:string, @Query('delivery_date') date:string) {
    return this.service.dispatch(h, date)
  }

  @Post('admin/deliveries/:id/retry-book')
  @HttpCode(204)
  retry(@Headers('authorization') h:string, @Param('id') id:string) {
    return this.service.retry(h, id)
  }

  @Post('webhooks/carrier/simulate')
  event(@Headers('authorization') h:string, @Body() b:{order_delivery_id:string;event:SimulatedWebhookEvent}) {
    return this.service.event(h, b)
  }
}
