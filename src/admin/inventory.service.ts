import { Injectable } from '@nestjs/common'
import { OperationsService } from '../operations/operations.service'
import * as inventory from './inventory'
import type { CreateManualPoPayload,CreateSupplierPayload,DiscardLotPayload,IssueFefoPayload,ReceivePoPayload } from './inventory-types'



@Injectable()
export class InventoryService {
  constructor(private readonly ops: OperationsService) {}

  async overview(header: string) {
    await this.ops.authorize(header,['ADMIN','WAREHOUSE'])
    return (await this.ops.read()).inventory
  }

  async createManualPurchaseOrder(header: string, body: CreateManualPoPayload) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.createManualPurchaseOrder(state,actor,body))
  }

  async approvePurchaseOrder(header: string, id: string) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.approvePurchaseOrder(state,actor,id))
  }

  async sendPurchaseOrderToSupplier(header: string, id: string) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.sendPurchaseOrderToSupplier(state,actor,id))
  }

  async receivePurchaseOrderGoods(header: string, id: string, body: ReceivePoPayload) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.receivePurchaseOrderGoods(state,actor,{...body,purchase_order_id:id}))
  }

  async resolvePoShortage(header: string, id: string, body: {strategy:'EMERGENCY_PO'|'SHORTAGE_P6'}) {
    const actor = await this.ops.authorize(header,['ADMIN','WAREHOUSE'])
    if (body.strategy === 'EMERGENCY_PO') await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.resolvePoShortage(state,actor,id, body.strategy))
  }

  async issueFefoToKitchen(header: string, body: IssueFefoPayload) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.issueFefoToKitchen(state,actor,body))
  }

  async discardInventoryLot(header: string, body: DiscardLotPayload) {
    const actor = await this.ops.authorize(header,['WAREHOUSE'])
    return this.ops.update(state => inventory.discardInventoryLot(state,actor,body))
  }

  async createSupplier(header: string, body: CreateSupplierPayload) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.createSupplier(state,actor,{...body,id:undefined}))
  }

  async editSupplier(header: string, id: string, body: CreateSupplierPayload) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.createSupplier(state,actor,{...body,id}))
  }

  async toggleSupplierActive(header: string, id: string) {
    const actor = await this.ops.authorize(header,['ADMIN'])
    return this.ops.update(state => inventory.toggleSupplierActive(state,actor,id))
  }
}
