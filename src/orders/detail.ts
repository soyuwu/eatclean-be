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
