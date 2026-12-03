import { Body,Controller,Get,HttpCode,Param,Patch,Post,Put } from '@nestjs/common'
import { CurrentUser,Roles,type Principal } from '../auth/authorization'
import type { CreateManualPoPayload,CreateSupplierPayload,DiscardLotPayload,IssueFefoPayload,ReceivePoPayload } from './inventory-types'
import { InventoryService } from './inventory.service'

@Controller('admin')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @Roles('ADMIN', 'WAREHOUSE')
  @Get('procurement-inventory')
  overview() {
    return this.service.overview()
  }

  @Roles('ADMIN')
  @Post('purchase-orders')
  createManualPurchaseOrder(@CurrentUser() principal: Principal, @Body() body: CreateManualPoPayload) {
    return this.service.createManualPurchaseOrder(principal, body)
  }

  @Roles('ADMIN')
  @Post('purchase-orders/:id/approve')
  approvePurchaseOrder(@CurrentUser() principal: Principal, @Param('id') id: string) {
    return this.service.approvePurchaseOrder(principal, id)
  }

  @Roles('WAREHOUSE')
  @Post('purchase-orders/:id/send')
  sendPurchaseOrderToSupplier(@CurrentUser() principal: Principal, @Param('id') id: string) {
    return this.service.sendPurchaseOrderToSupplier(principal, id)
  }

  @Roles('WAREHOUSE')
  @Post('purchase-orders/:id/receive')
  receivePurchaseOrderGoods(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() body: ReceivePoPayload) {
    return this.service.receivePurchaseOrderGoods(principal, id, body)
  }

  @Roles('ADMIN', 'WAREHOUSE')
  @Post('purchase-orders/:id/shortage')
  resolvePoShortage(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() body: {strategy:'EMERGENCY_PO'|'SHORTAGE_P6'}) {
    return this.service.resolvePoShortage(principal, id, body)
  }

  @Roles('WAREHOUSE')
  @Post('inventory/issue-fefo')
  @HttpCode(204)
  issueFefoToKitchen(@CurrentUser() principal: Principal, @Body() body: IssueFefoPayload) {
    return this.service.issueFefoToKitchen(principal, body)
  }

  @Roles('WAREHOUSE')
  @Post('inventory/discard')
  @HttpCode(204)
  discardInventoryLot(@CurrentUser() principal: Principal, @Body() body: DiscardLotPayload) {
    return this.service.discardInventoryLot(principal, body)
  }

  @Roles('ADMIN')
  @Post('suppliers')
  createSupplier(@CurrentUser() principal: Principal, @Body() body: CreateSupplierPayload) {
    return this.service.createSupplier(principal, body)
  }

  @Roles('ADMIN')
  @Put('suppliers/:id')
  editSupplier(@CurrentUser() principal: Principal, @Param('id') id: string, @Body() body: CreateSupplierPayload) {
    return this.service.editSupplier(principal, id, body)
  }

  @Roles('ADMIN')
  @Patch('suppliers/:id/toggle')
  toggleSupplierActive(@CurrentUser() principal: Principal, @Param('id') id: string) {
    return this.service.toggleSupplierActive(principal, id)
  }
}
