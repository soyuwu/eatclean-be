import { BadRequestException, ConflictException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { toIsoDate } from '../catalog/schedule'
import type { ProcurementInventoryData } from './inventory-types'
import type { ProductionPackingData } from '../fulfillment/production-types'

import { validateRequest } from '../validation/request-validation'
import { SupplierDto } from './supplier.dto'
import type {
  CreateManualPoPayload,
  CreateSupplierPayload,
  DiscardLotPayload,
  IssueFefoPayload,
  PurchaseOrderDetail,
  ReceivePoPayload,
  Supplier,
} from './inventory-types'
import { ReceiptDto } from './receipt.dto'
import { purchaseOrderPricing, requirePurchaseOrderPrices, validUnitPrice } from './pricing'

export function updatePurchaseOrderPrices(state: InventoryWork, id: string, input: unknown): PurchaseOrderDetail {
  const po = state.inventory.purchase_orders.find((p) => p.id === id)
  if (!po) throw new BadRequestException('Không tìm thấy PO.')
  if (po.status !== 'DRAFT') throw new ConflictException('Chỉ được cập nhật đơn giá PO nháp.')
  const items = (input as { items?: unknown } | null)?.items
  if (!Array.isArray(items) || !items.length || items.some((i) =>
    !i || typeof i.purchase_order_item_id !== 'string' || !validUnitPrice(i.unit_price)) ||
    new Set(items.map((i) => i.purchase_order_item_id)).size !== items.length)
    throw new BadRequestException('Danh sách đơn giá không hợp lệ. Đơn giá phải là số nguyên dương theo VND.')
  if (items.some((i) => !po.items.some((line) => line.id === i.purchase_order_item_id)))
    throw new BadRequestException('Dòng hàng không thuộc PO này.')
  for (const item of items) po.items.find((i) => i.id === item.purchase_order_item_id)!.unit_price = item.unit_price
  return { ...po, ...purchaseOrderPricing(po) }
}

interface InventoryWork {
  inventory: ProcurementInventoryData
  production?: Record<string, ProductionPackingData>
  ownReservations?: Map<string, number>
}

export function approvePurchaseOrder(
  state: InventoryWork,
  actor: string,
  po_id: string,
): PurchaseOrderDetail {
  const data = state.inventory
  let updated: PurchaseOrderDetail | null = null
  data.purchase_orders = data.purchase_orders.map((po) => {
    if (po.id !== po_id) return po
    if (po.status !== 'DRAFT') {
      throw new BadRequestException('Chỉ đơn mua hàng ở trạng thái DRAFT mới được phê duyệt.')
    }
    requirePurchaseOrderPrices(po)
    updated = {
      ...po,
      status: 'APPROVED',
      approved_by_user_id: actor,
    }
    return updated
  })
  if (!updated) throw new BadRequestException('Không tìm thấy PO.')

  return updated
}

export function sendPurchaseOrderToSupplier(state: InventoryWork, po_id: string): PurchaseOrderDetail {
  const data = state.inventory
  let updated: PurchaseOrderDetail | null = null
  data.purchase_orders = data.purchase_orders.map((po) => {
    if (po.id !== po_id) return po
    if (po.status !== 'APPROVED') {
      throw new BadRequestException('Chỉ PO đã được Admin duyệt (APPROVED) mới được xuất PDF & gửi NCC.')
    }
    requirePurchaseOrderPrices(po)
    updated = {
      ...po,
      status: 'SENT',
      sent_at: new Date().toISOString(),
    }
    return updated
  })
  if (!updated) throw new BadRequestException('Không tìm thấy PO.')

  return updated
}

export function receivePurchaseOrderGoods(
  state: InventoryWork,
  actor: string,
  payload: ReceivePoPayload,
): PurchaseOrderDetail {
  validateRequest(ReceiptDto, { items: payload.items }, 'Invalid receipt')
  if (new Set(payload.items.map((i) => i.purchase_order_item_id)).size !== payload.items.length)
    throw new BadRequestException('Invalid receipt')
  const data = state.inventory
  const targetPo = data.purchase_orders.find((p) => p.id === payload.purchase_order_id)
  if (!targetPo) throw new BadRequestException('Không tìm thấy đơn mua hàng.')

  const todayIso = toIsoDate(new Date())
  if (!['SENT', 'PARTIALLY_RECEIVED'].includes(targetPo.status))
    throw new ConflictException('Purchase order not awaiting receipt')
  const totalReceiving = payload.items.reduce((sum, i) => sum + (i.received_qty > 0 ? i.received_qty : 0), 0)
  if (totalReceiving <= 0) {
    throw new BadRequestException('Vui lòng nhập số lượng thực nhận lớn hơn 0 cho ít nhất một dòng hàng.')
  }

  for (const rec of payload.items) {
    if (rec.received_qty <= 0) continue
    const poItem = targetPo.items.find((i) => i.id === rec.purchase_order_item_id)
    if (!poItem) throw new BadRequestException('Invalid receipt item')
    const remaining = Number((poItem.ordered_qty - poItem.received_qty_total).toFixed(3))
    if (rec.received_qty > remaining + 0.0001) {
      throw new BadRequestException(
        `Số lượng nhập của "${poItem.ingredient_name}" (${rec.received_qty} ${poItem.unit}) vượt quá phần còn thiếu (${remaining} ${poItem.unit}).`,
      )
    }
    const exp = rec.expiry_date || poItem.default_expiry_date
    if (exp < todayIso) {
      throw new BadRequestException(
        `Chặn nhập kho: Hạn sử dụng của "${poItem.ingredient_name}" (${exp}) đã quá hạn.`,
      )
    }
  }

  const nowIso = new Date().toISOString()
  const updatedItems = targetPo.items.map((item) => {
    const rec = payload.items.find((i) => i.purchase_order_item_id === item.id)
    if (!rec || rec.received_qty <= 0) return item

    const lotCode = rec.lot_code.trim() || item.default_lot_code
    const expiry = rec.expiry_date || item.default_expiry_date
    const existing = data.inventory_lots.find(
      (l) => l.ingredient_id === item.ingredient_id && l.lot_code === lotCode,
    )
    if (existing && (existing.purchase_order_item_id !== item.id || existing.expiry_date !== expiry))
      throw new ConflictException('Lot code already identifies another receipt source or expiry')
    const lotId = existing?.id ?? `lot-${randomUUID()}-${item.id}`
    if (existing) {
      existing.received_qty = Number((existing.received_qty + rec.received_qty).toFixed(3))
      existing.quantity_on_hand = Number((existing.quantity_on_hand + rec.received_qty).toFixed(3))
    } else {
      data.inventory_lots.push({
        id: lotId,
        ingredient_id: item.ingredient_id,
        ingredient_name: item.ingredient_name,
        unit: item.unit,
        purchase_order_item_id: item.id,
        lot_code: lotCode,
        received_qty: rec.received_qty,
        quantity_on_hand: rec.received_qty,
        reserved_qty: 0,
        received_at: nowIso,
        expiry_date: expiry,
      })
    }

    data.stock_movements.unshift({
      id: `mv-${randomUUID()}-${item.id}`,
      inventory_lot_id: lotId,
      lot_code: lotCode,
      ingredient_name: item.ingredient_name,
      unit: item.unit,
      production_batch_id: null,
      created_by_user_id: actor,
      reason: 'RECEIPT',
      qty: rec.received_qty,
      moved_at: nowIso,
    })

    return {
      ...item,
      received_qty_total: Number((item.received_qty_total + rec.received_qty).toFixed(3)),
    }
  })

  const hasShortage = updatedItems.some((i) => i.received_qty_total < i.ordered_qty)
  const nextStatus = hasShortage ? 'PARTIALLY_RECEIVED' : 'RECEIVED'

  const updatedPo: PurchaseOrderDetail = {
    ...targetPo,
    status: nextStatus,
    items: updatedItems,
  }
  data.purchase_orders = data.purchase_orders.map((po) => (po.id === targetPo.id ? updatedPo : po))

  return updatedPo
}

export function resolvePoShortage(
  state: InventoryWork,
  actor: string,
  po_id: string,
  strategy: 'EMERGENCY_PO' | 'SHORTAGE_P6',
): PurchaseOrderDetail {
  if (!['EMERGENCY_PO', 'SHORTAGE_P6'].includes(strategy)) throw new BadRequestException('Invalid strategy')
  const data = state.inventory
  const target = data.purchase_orders.find((p) => p.id === po_id)
  if (!target) throw new BadRequestException('Không tìm thấy PO.')

  if (target.shortage_resolution || target.status !== 'PARTIALLY_RECEIVED')
    throw new ConflictException('No unresolved shortage')
  if (strategy === 'EMERGENCY_PO') requirePurchaseOrderPrices(target)
  const updated: PurchaseOrderDetail = {
    ...target,
    shortage_resolution: strategy,
  }
  data.purchase_orders = data.purchase_orders.map((p) => (p.id === po_id ? updated : p))

  if (strategy === 'EMERGENCY_PO') {
    const emergencyId = randomUUID()
    const shortageItems = target.items
      .filter((i) => i.ordered_qty > i.received_qty_total)
      .map((i, idx) => ({
        ...i,
        id: `poi-emg-${randomUUID()}-${idx}`,
        purchase_order_id: emergencyId,
        ordered_qty: Number((i.ordered_qty - i.received_qty_total).toFixed(3)),
        received_qty_total: 0,
        default_lot_code: `${i.default_lot_code}-BU`,
      }))

    if (shortageItems.length > 0) {
      const emergencyPo: PurchaseOrderDetail = {
        id: emergencyId,
        po_code: `${target.po_code}-BU`,
        supplier_id: target.supplier_id,
        supplier_name: target.supplier_name,
        supplier_email: target.supplier_email,
        delivery_day_plan_id: target.delivery_day_plan_id,
        approved_by_user_id: actor,
        po_type: 'FRESH',
        status: 'APPROVED',
        expected_date: target.expected_date,
        sent_at: null,
        shortage_resolution: null,
        items: shortageItems,
      }
      data.purchase_orders.unshift(emergencyPo)
    }
  }

  return updated
}

export function issueFefoToKitchen(state: InventoryWork, actor: string, payload: IssueFefoPayload): void {
  if (!Number.isFinite(payload.qty)) throw new BadRequestException('Invalid quantity')
  const data = state.inventory
  const lot = data.inventory_lots.find((l) => l.id === payload.inventory_lot_id)
  if (!lot) throw new BadRequestException('Không tìm thấy lô tồn kho.')
  const todayIso = toIsoDate(new Date())
  const requiredMinExpiry =
    payload.delivery_date && payload.delivery_date > todayIso ? payload.delivery_date : todayIso
  if (lot.expiry_date < requiredMinExpiry) {
    throw new BadRequestException(
      `Chặn xuất kho FEFO: Lô ${lot.lot_code} (HSD ${lot.expiry_date}) sớm hơn ngày giao ${requiredMinExpiry} — không được phép xuất bếp.`,
    )
  }
  if (payload.qty <= 0) throw new BadRequestException('Số lượng xuất phải lớn hơn 0.')
  if (payload.qty > lot.quantity_on_hand) {
    throw new BadRequestException(
      `Chặn xuất kho: Số lượng xuất (${payload.qty} ${lot.unit}) vượt quá tồn hiện có (${lot.quantity_on_hand} ${lot.unit}) — tồn kho không được âm.`,
    )
  }

  const own = state.ownReservations?.get(lot.id) ?? 0
  if (payload.qty > Number((lot.quantity_on_hand - lot.reserved_qty + own).toFixed(3)))
    throw new ConflictException('Stock is reserved for another delivery plan')
  lot.quantity_on_hand = Number((lot.quantity_on_hand - payload.qty).toFixed(3))
  lot.reserved_qty = Number((lot.reserved_qty - Math.min(own, payload.qty)).toFixed(3))

  data.stock_movements.unshift({
    id: `mv-${randomUUID()}`,
    inventory_lot_id: lot.id,
    lot_code: lot.lot_code,
    ingredient_name: lot.ingredient_name,
    unit: lot.unit,
    production_batch_id: payload.production_batch_id,
    created_by_user_id: actor,
    reason: 'ISSUE_TO_KITCHEN',
    qty: payload.qty,
    moved_at: new Date().toISOString(),
  })

  const batch = Object.values(state.production ?? {})
    .flatMap((day) => day.batches)
    .find((b) => b.id === payload.production_batch_id)
  if (!batch || batch.status === 'PORTIONED') throw new ConflictException('Invalid production batch')
  const minExpiry = [todayIso, batch.delivery_date].sort()[1]
  if (
    data.inventory_lots.some(
      (other) =>
        other.ingredient_id === lot.ingredient_id &&
        other.quantity_on_hand - other.reserved_qty + (state.ownReservations?.get(other.id) ?? 0) > 0 &&
        other.expiry_date >= minExpiry &&
        other.expiry_date < lot.expiry_date,
    )
  )
    throw new ConflictException('Use the earliest eligible lot first')
  if (lot.expiry_date < batch.delivery_date) throw new ConflictException('Lot expires before delivery')
  batch.material_lots.push({
    id: randomUUID(),
    production_batch_id: batch.id,
    inventory_lot_id: lot.id,
    lot_code: lot.lot_code,
    ingredient_name: lot.ingredient_name,
    used_qty: payload.qty,
    ingredient_id: lot.ingredient_id,
    unit: lot.unit,
    expiry_date: lot.expiry_date,
  })
  batch.status = 'IN_PROGRESS'
  return
}

export function discardInventoryLot(state: InventoryWork, actor: string, payload: DiscardLotPayload): void {
  if (!Number.isFinite(payload.qty) || !['DISCARD_EXPIRED', 'DISCARD_DAMAGED'].includes(payload.reason))
    throw new BadRequestException('Invalid discard')
  const data = state.inventory
  const lot = data.inventory_lots.find((l) => l.id === payload.inventory_lot_id)
  if (!lot) throw new BadRequestException('Không tìm thấy lô tồn kho.')
  if (payload.qty <= 0 || payload.qty > lot.quantity_on_hand) {
    throw new BadRequestException('Số lượng hủy vượt quá tồn hiện có của lô.')
  }

  lot.quantity_on_hand = Number((lot.quantity_on_hand - payload.qty).toFixed(3))
  lot.reserved_qty = Math.min(lot.reserved_qty, lot.quantity_on_hand)
  data.stock_movements.unshift({
    id: `mv-${randomUUID()}`,
    inventory_lot_id: lot.id,
    lot_code: lot.lot_code,
    ingredient_name: lot.ingredient_name,
    unit: lot.unit,
    production_batch_id: null,
    created_by_user_id: actor,
    reason: payload.reason,
    qty: payload.qty,
    moved_at: new Date().toISOString(),
  })

  return
}

export function createManualPurchaseOrder(
  state: InventoryWork,
  payload: CreateManualPoPayload,
): PurchaseOrderDetail {
  if (
    !validUnitPrice(payload.unit_price) ||
    !Number.isFinite(payload.ordered_qty) ||
    payload.ordered_qty <= 0 ||
    typeof payload.ingredient_name !== 'string' ||
    !payload.ingredient_name.trim() ||
    typeof payload.unit !== 'string' ||
    !payload.unit.trim() ||
    !['FRESH', 'DRY_PACKAGING'].includes(payload.po_type) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(payload.expected_date) ||
    state.inventory.paused_supplier_ids?.includes(payload.supplier_id)
  )
    throw new BadRequestException('Invalid purchase order')
  const data = state.inventory
  const sup = data.suppliers.find((s) => s.id === payload.supplier_id)
  if (!sup) throw new BadRequestException('Không tìm thấy nhà cung cấp.')

  const poId = `po-man-${randomUUID()}`
  const seq = String(data.purchase_orders.length + 1).padStart(2, '0')
  const prefix = payload.po_type === 'FRESH' ? 'FR' : 'DRY'
  const poCode = `PO-${toIsoDate(new Date()).slice(0, 7).replace('-', '')}-${prefix}-${seq}`
  const created: PurchaseOrderDetail = {
    id: poId,
    po_code: poCode,
    supplier_id: sup.id,
    supplier_name: sup.name,
    supplier_email: sup.email,
    delivery_day_plan_id: null,
    approved_by_user_id: null,
    po_type: payload.po_type,
    status: 'DRAFT',
    expected_date: payload.expected_date,
    sent_at: null,
    shortage_resolution: null,
    items: [
      {
        id: `poi-man-${randomUUID()}`,
        purchase_order_id: poId,
        ingredient_id: `ing-man-${randomUUID()}`,
        ingredient_name: payload.ingredient_name.trim(),
        unit: payload.unit.trim() || 'kg',
        ordered_qty: payload.ordered_qty,
        received_qty_total: 0,
        unit_price: payload.unit_price,
        default_lot_code: `LOT-${prefix}-${seq}`,
        default_expiry_date: payload.expected_date,
      },
    ],
  }
  Object.assign(created, purchaseOrderPricing(created))
  data.purchase_orders.unshift(created)

  return created
}

export function createSupplier(state: InventoryWork, payload: CreateSupplierPayload): Supplier {
  validateRequest(SupplierDto, payload, 'Missing supplier name')
  const data = state.inventory
  if (payload.id) {
    const target = data.suppliers.find((s) => s.id === payload.id)
    if (!target) throw new BadRequestException('Không tìm thấy nhà cung cấp.')
    target.name = payload.name.trim()
    target.email = payload.email?.trim() || null
    target.phone = payload.phone?.trim() || null
    target.address = payload.address?.trim() || null

    return target
  }
  const created: Supplier = {
    id: `sup-${randomUUID()}`,
    name: payload.name.trim(),
    email: payload.email?.trim() || null,
    phone: payload.phone?.trim() || null,
    address: payload.address?.trim() || null,
  }
  data.suppliers.unshift(created)

  return created
}

export function toggleSupplierActive(
  state: InventoryWork,
  supplier_id: string,
): { supplier: Supplier; is_paused: boolean } {
  const data = state.inventory
  const target = data.suppliers.find((s) => s.id === supplier_id)
  if (!target) throw new BadRequestException('Không tìm thấy nhà cung cấp.')
  const pausedSet = new Set(data.paused_supplier_ids ?? [])
  let is_paused = false
  if (pausedSet.has(supplier_id)) {
    pausedSet.delete(supplier_id)
    is_paused = false
  } else {
    pausedSet.add(supplier_id)
    is_paused = true
  }
  data.paused_supplier_ids = Array.from(pausedSet)

  return { supplier: target, is_paused }
}
