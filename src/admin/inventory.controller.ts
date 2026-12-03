import { Body,Controller,Get,Headers,HttpCode,Param,Patch,Post,Put } from '@nestjs/common'
import type { CreateManualPoPayload,CreateSupplierPayload,DiscardLotPayload,IssueFefoPayload,ReceivePoPayload } from './inventory-types'
import { InventoryService } from './inventory.service'

@Controller('admin')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @Get('procurement-inventory')
  overview(@Headers('authorization') header: string) {
    return this.service.overview(header)
  }

  @Post('purchase-orders')
  createManualPurchaseOrder(@Headers('authorization') header: string, @Body() body: CreateManualPoPayload) {
    return this.service.createManualPurchaseOrder(header, body)
  }

  @Post('purchase-orders/:id/approve')
  approvePurchaseOrder(@Headers('authorization') header: string, @Param('id') id: string) {
    return this.service.approvePurchaseOrder(header, id)
  }

  @Post('purchase-orders/:id/send')
  sendPurchaseOrderToSupplier(@Headers('authorization') header: string, @Param('id') id: string) {
    return this.service.sendPurchaseOrderToSupplier(header, id)
  }

  @Post('purchase-orders/:id/receive')
  receivePurchaseOrderGoods(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: ReceivePoPayload) {
    return this.service.receivePurchaseOrderGoods(header, id, body)
  }

  @Post('purchase-orders/:id/shortage')
  resolvePoShortage(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: {strategy:'EMERGENCY_PO'|'SHORTAGE_P6'}) {
    return this.service.resolvePoShortage(header, id, body)
  }

  @Post('inventory/issue-fefo')
  @HttpCode(204)
  issueFefoToKitchen(@Headers('authorization') header: string, @Body() body: IssueFefoPayload) {
    return this.service.issueFefoToKitchen(header, body)
  }

  @Post('inventory/discard')
  @HttpCode(204)
  discardInventoryLot(@Headers('authorization') header: string, @Body() body: DiscardLotPayload) {
    return this.service.discardInventoryLot(header, body)
  }

  @Post('suppliers')
  createSupplier(@Headers('authorization') header: string, @Body() body: CreateSupplierPayload) {
    return this.service.createSupplier(header, body)
  }

  @Put('suppliers/:id')
  editSupplier(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: CreateSupplierPayload) {
    return this.service.editSupplier(header, id, body)
  }

  @Patch('suppliers/:id/toggle')
  toggleSupplierActive(@Headers('authorization') header: string, @Param('id') id: string) {
    return this.service.toggleSupplierActive(header, id)
  }
}
