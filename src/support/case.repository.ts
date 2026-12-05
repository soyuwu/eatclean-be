import { EntityManager, In } from 'typeorm'
import { rows } from '../database/rows'
import type { CheckoutOrderRecord } from '../orders/types'
import type { SupportCaseDetail } from './types'

export async function loadCases(manager: EntityManager, orders: CheckoutOrderRecord[]) {
  if (!orders.length) return []
  const cases = await rows(manager, 'support_cases', {
    where: { order_id: In(orders.map((r) => r.order.id)) },
    order: { created_at: 'DESC', id: 'ASC' },
  })
  const where = { support_case_id: In(cases.map((c) => c.id)) }
  const lines = await rows(manager, 'support_case_items', { where })
  const refunds = await rows(manager, 'refunds', { where, order: { created_at: 'ASC' } })
  return cases.map((c) => {
    const r = orders.find((r) => r.order.id === c.order_id)!
    const delivery = r.order_deliveries.find((d) => d.id === c.order_delivery_id)
    return {
      ...c,
      order_code: r.order.order_code,
      delivery_code: delivery?.delivery_code ?? null,
      delivery_date: delivery?.delivery_date ?? null,
      refunds: refunds.filter((f) => f.support_case_id === c.id),
      items: lines
        .filter((i) => i.support_case_id === c.id)
        .map((line) => {
          const item = r.order_items.find((i) => i.id === line.order_item_id)!
          return {
            ...line,
            item_name: item.dish_name ?? item.add_on_name,
            item_type: item.item_type,
            unit_price: item.unit_price,
          }
        }),
    }
  }) as SupportCaseDetail[]
}
