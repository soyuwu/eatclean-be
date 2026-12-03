import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Put, ForbiddenException } from '@nestjs/common'
import { OperationsService } from '../operations/operations.service'
import * as inventory from './inventory'
import type { CreateManualPoPayload, ReceivePoPayload, IssueFefoPayload, DiscardLotPayload, CreateSupplierPayload } from './inventory-types'

@Controller('admin')
export class InventoryController {
  constructor(private readonly ops: OperationsService) {}

  @Get('procurement-inventory')
  async overview(@Headers('authorization') header: string) {
    await this.ops.authorize(header,['ADMIN','WAREHOUSE'])
    return (await this.ops.read()).inventory
  }

  @Post('purchase-orders')
  async createManualPurchaseOrder(@Headers('authorization') header: string, @Body() body: CreateManualPoPayload) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.createManualPurchaseOrder(state,actor,body))
  }

  @Post('purchase-orders/:id/approve')
  async approvePurchaseOrder(@Headers('authorization') header: string, @Param('id') id: string) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.approvePurchaseOrder(state,actor,id))
  }

  @Post('purchase-orders/:id/send')
  async sendPurchaseOrderToSupplier(@Headers('authorization') header: string, @Param('id') id: string) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.sendPurchaseOrderToSupplier(state,actor,id))
  }

  @Post('purchase-orders/:id/receive')
  async receivePurchaseOrderGoods(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: ReceivePoPayload) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.receivePurchaseOrderGoods(state,actor,{...body,purchase_order_id:id}))
  }

  @Post('purchase-orders/:id/shortage')
  async resolvePoShortage(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: {strategy:'EMERGENCY_PO'|'SHORTAGE_P6'}) {
    const actor = await this.ops.authorize(header,['ADMIN','WAREHOUSE'])
    if (body.strategy === 'EMERGENCY_PO') await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.resolvePoShortage(state,actor,id, body.strategy))
  }

  @Post('inventory/issue-fefo') @HttpCode(204)
  async issueFefoToKitchen(@Headers('authorization') header: string, @Body() body: IssueFefoPayload) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.issueFefoToKitchen(state,actor,body))
  }

  @Post('inventory/discard') @HttpCode(204)
  async discardInventoryLot(@Headers('authorization') header: string, @Body() body: DiscardLotPayload) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.discardInventoryLot(state,actor,body))
  }

  @Post('suppliers')
  async createSupplier(@Headers('authorization') header: string, @Body() body: CreateSupplierPayload) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.createSupplier(state,actor,{...body,id:undefined}))
  }

  @Put('suppliers/:id')
  async editSupplier(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: CreateSupplierPayload) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.createSupplier(state,actor,{...body,id}))
  }

  @Patch('suppliers/:id/toggle')
  async toggleSupplierActive(@Headers('authorization') header: string, @Param('id') id: string) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.toggleSupplierActive(state,actor,id))
  }
}
