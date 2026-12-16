import type { EntityManager } from 'typeorm'
import type { CustomerShipment } from './detail'

// IDs come from the authenticated customer's orders, never directly from the request.
export async function loadCustomerShipments(
  manager: EntityManager,
  deliveryIds: string[],
): Promise<Map<string, CustomerShipment>> {
  if (!deliveryIds.length) return new Map()
  const shipments = await manager.query(`
    SELECT DISTINCT ON (s.order_delivery_id)
      s.id, s.order_delivery_id, s.carrier_id, c.code AS carrier_code,
      c.name AS carrier_name, s.tracking_code, s.fee, s.is_simulated,
      s.is_active, s.status, s.booked_at
    FROM shipments s
    JOIN carriers c ON c.id = s.carrier_id
    WHERE s.order_delivery_id = ANY($1::text[])
    ORDER BY s.order_delivery_id, s.is_active DESC NULLS LAST,
      s.booked_at DESC, s.id DESC
  `, [deliveryIds]) as (Omit<CustomerShipment, 'fee' | 'booked_at'> & {
    fee: number | string
    booked_at: Date | string
  })[]
  return new Map(shipments.map((shipment) => [shipment.order_delivery_id, {
    ...shipment,
    fee: Number(shipment.fee),
    booked_at: new Date(shipment.booked_at).toISOString(),
  }]))
}
