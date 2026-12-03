import { Injectable,ForbiddenException as RoleForbidden } from '@nestjs/common'
import type { Principal } from '../auth/authorization'
import { OperationsRepository } from '../operations/operations.repository'
import * as inventory from './inventory'
import type { CreateManualPoPayload,CreateSupplierPayload,DiscardLotPayload,IssueFefoPayload,ReceivePoPayload } from './inventory-types'



@Injectable()
export class InventoryService {
  constructor(private readonly ops: OperationsRepository) {}

  async overview() {
    return (await this.ops.read()).inventory
  }

  async createManualPurchaseOrder(principal: Principal, body: CreateManualPoPayload) {
    const actor = principal.id
    return this.ops.update(state => inventory.createManualPurchaseOrder(state,actor,body))
  }

  async approvePurchaseOrder(principal: Principal, id: string) {
    const actor = principal.id
    return this.ops.update(state => inventory.approvePurchaseOrder(state,actor,id))
  }

  async sendPurchaseOrderToSupplier(principal: Principal, id: string) {
    const actor = principal.id
    return this.ops.update(state => inventory.sendPurchaseOrderToSupplier(state,actor,id))
  }

  async receivePurchaseOrderGoods(principal: Principal, id: string, body: ReceivePoPayload) {
    const actor = principal.id
    return this.ops.update(state => inventory.receivePurchaseOrderGoods(state,actor,{...body,purchase_order_id:id}))
  }

  async resolvePoShortage(principal: Principal, id: string, body: {strategy:'EMERGENCY_PO'|'SHORTAGE_P6'}) {
    const actor = principal.id
    if (body.strategy === 'EMERGENCY_PO' && principal.role !== 'ADMIN') throw new RoleForbidden()
    return this.ops.update(state => inventory.resolvePoShortage(state,actor,id, body.strategy))
  }

  async issueFefoToKitchen(principal: Principal, body: IssueFefoPayload) {
    const actor = principal.id
    return this.ops.update(state => inventory.issueFefoToKitchen(state,actor,body))
  }

  async discardInventoryLot(principal: Principal, body: DiscardLotPayload) {
    const actor = principal.id
    return this.ops.update(state => inventory.discardInventoryLot(state,actor,body))
  }

  async createSupplier(principal: Principal, body: CreateSupplierPayload) {
    const actor = principal.id
    return this.ops.update(state => inventory.createSupplier(state,actor,{...body,id:undefined}))
  }

  async editSupplier(principal: Principal, id: string, body: CreateSupplierPayload) {
    const actor = principal.id
    return this.ops.update(state => inventory.createSupplier(state,actor,{...body,id}))
  }

  async toggleSupplierActive(principal: Principal, id: string) {
    const actor = principal.id
    return this.ops.update(state => inventory.toggleSupplierActive(state,actor,id))
  }
}
