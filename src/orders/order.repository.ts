import { EntityManager, In } from 'typeorm'
import { rows, omit, Row } from '../database/rows'
import type { CheckoutOrderRecord } from './types'

export async function loadOrders(manager: EntityManager, headers: Row[]): Promise<CheckoutOrderRecord[]> {
  if (!headers.length) return []
  const where = { order_id: In(headers.map((h) => h.id)) }
  const items = await rows(manager, 'order_items', { where, order: { position: 'ASC' } })
  const deliveries = await rows(manager, 'order_deliveries', { where, order: { day_sequence: 'ASC' } })
  const payments = await rows(manager, 'payments', { where, order: { attempt: 'DESC' } })
  return headers.map((header) => {
    const { package_name, package_code, ...order } = header
    return {
      order,
      package_name,
      package_code,
      order_items: items
        .filter((i) => i.order_id === header.id)
        .map((i) => omit(i, 'position', i.item_type === 'DISH' ? 'add_on_name' : 'dish_name')),
      order_deliveries: deliveries.filter((d) => d.order_id === header.id),
      payment: omit(payments.find((p) => p.order_id === header.id)!, 'attempt'),
    }
  }) as CheckoutOrderRecord[]
}

export function orderRows(records: CheckoutOrderRecord[]) {
  return {
    orders: records.map((r) => ({ ...r.order, package_code: r.package_code, package_name: r.package_name })),
    order_items: records.flatMap((r) => r.order_items.map((i, position) => ({ ...i, position }))),
    order_deliveries: records.flatMap((r) => r.order_deliveries),
    payments: records.map((r) => r.payment),
  }
}
