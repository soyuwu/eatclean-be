import { Injectable, ForbiddenException } from '@nestjs/common'
import type { Principal } from '../auth/authorization'
import { InventoryRepository } from './inventory.repository'
import { loadBatch, persistIssue } from '../fulfillment/production.repository'
import * as inventory from './inventory'
import type {
  CreateManualPoPayload,
  CreateSupplierPayload,
  DiscardLotPayload,
  IssueFefoPayload,
  ReceivePoPayload,
} from './inventory-types'

@Injectable()
export class InventoryService {
  constructor(private readonly repository: InventoryRepository) {}

  async overview() {
    return this.repository.read()
  }

  async createManualPurchaseOrder(body: CreateManualPoPayload) {
    return this.repository.edit((data) => inventory.createManualPurchaseOrder({ inventory: data }, body))
  }

  async approvePurchaseOrder(principal: Principal, id: string) {
    const actor = principal.id
    return this.repository.edit((data) => inventory.approvePurchaseOrder({ inventory: data }, actor, id))
  }

  async updatePurchaseOrderPrices(id: string, body: unknown) {
    return this.repository.edit((data) => inventory.updatePurchaseOrderPrices({ inventory: data }, id, body))
  }

  async sendPurchaseOrderToSupplier(id: string) {
    return this.repository.edit((data) => inventory.sendPurchaseOrderToSupplier({ inventory: data }, id))
  }

  async receivePurchaseOrderGoods(principal: Principal, id: string, body: ReceivePoPayload) {
    const actor = principal.id
    return this.repository.edit((data) =>
      inventory.receivePurchaseOrderGoods({ inventory: data }, actor, { ...body, purchase_order_id: id }),
    )
  }

  async resolvePoShortage(
    principal: Principal,
    id: string,
    body: { strategy: 'EMERGENCY_PO' | 'SHORTAGE_P6' },
  ) {
    const actor = principal.id
    if (body.strategy === 'EMERGENCY_PO' && principal.role !== 'ADMIN') throw new ForbiddenException()
    return this.repository.edit((data) =>
      inventory.resolvePoShortage({ inventory: data }, actor, id, body.strategy),
    )
  }

  async issueFefoToKitchen(principal: Principal, body: IssueFefoPayload) {
    const actor = principal.id
    return this.repository.edit(async (data, manager) => {
      const batch = await loadBatch(manager, body.production_batch_id)
      const production = batch
        ? {
            [batch.delivery_date]: {
              delivery_date: batch.delivery_date,
              batches: [batch],
              packings: [],
              cold_storage_slots: [],
            },
          }
        : {}
      const reservations = batch
        ? await manager.query(
            'SELECT inventory_lot_id,reserved_qty FROM stock_reservations WHERE delivery_day_plan_id=$1 AND released_at IS NULL',
            [batch.delivery_day_plan_id],
          )
        : []
      const ownReservations = new Map<string, number>(
        reservations.map((r: { inventory_lot_id: string; reserved_qty: string }) => [
          r.inventory_lot_id,
          Number(r.reserved_qty),
        ]),
      )
      inventory.issueFefoToKitchen({ inventory: data, production, ownReservations }, actor, body)
      await persistIssue(manager, batch!, body.inventory_lot_id, body.qty)
    })
  }

  async discardInventoryLot(principal: Principal, body: DiscardLotPayload) {
    const actor = principal.id
    return this.repository.edit((data) => inventory.discardInventoryLot({ inventory: data }, actor, body))
  }

  async createSupplier(body: CreateSupplierPayload) {
    return this.repository.edit((data) =>
      inventory.createSupplier({ inventory: data }, { ...body, id: undefined }),
    )
  }

  async editSupplier(id: string, body: CreateSupplierPayload) {
    return this.repository.edit((data) => inventory.createSupplier({ inventory: data }, { ...body, id }))
  }

  async toggleSupplierActive(id: string) {
    return this.repository.edit((data) => inventory.toggleSupplierActive({ inventory: data }, id))
  }
}
