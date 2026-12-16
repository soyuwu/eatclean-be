export interface CustomerShipment {
  id: string
  order_delivery_id: string
  carrier_id: string
  carrier_code: string
  carrier_name: string
  tracking_code: string
  fee: number
  is_simulated: boolean
  is_active: boolean | null
  status: string
  booked_at: string
}

export interface Review {
  id: string
  order_delivery_id: string
  customer_profile_id: string
  rating: number
  comment: string | null
  created_at: string
}

export interface SubmitReviewRequest {
  order_delivery_id: string
  rating: number
  comment: string
}
