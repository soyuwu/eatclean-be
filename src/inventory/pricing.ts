import { ConflictException } from '@nestjs/common'
import type { PurchaseOrderDetail } from './inventory-types'

export function validUnitPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 999999999999
}

export function purchaseOrderPricing(po: Pick<PurchaseOrderDetail, 'items'>) {
  const priced = po.items.length > 0 && po.items.every((i) => validUnitPrice(i.unit_price))
  return {
    pricing_status: priced ? 'PRICED' as const : 'MISSING_PRICE' as const,
    estimated_total_vnd: priced ? Math.round(po.items.reduce((sum, i) => sum + i.ordered_qty * i.unit_price!, 0)) : null,
  }
}

export function requirePurchaseOrderPrices(po: PurchaseOrderDetail): void {
  const pricing = purchaseOrderPricing(po)
  if (pricing.pricing_status !== 'PRICED' || !Number.isSafeInteger(pricing.estimated_total_vnd))
    throw new ConflictException({ code: 'PO_PRICE_REQUIRED', message: 'Cần nhập đơn giá VND nguyên dương cho tất cả dòng hàng trước khi duyệt hoặc gửi PO.' })
}
