export interface SepayWebhookEvent {
  id: string | number
  gateway?: string | null
  transactionDate?: string | null
  accountNumber: string
  subAccount?: string | null
  code?: string | number | null
  content?: string | null
  transferType: string
  description?: string | null
  transferAmount: number | string
  accumulated?: number | string | null
  referenceCode?: string | null
}

export interface NormalizedSepayEvent {
  id: string
  accountNumber: string
  subAccount: string | null
  code: string | number | null
  content: string | null
  transferType: string
  transferAmount: number
  referenceCode: string | null
}

export interface LockedPaymentRow {
  id: string
  order_id: string
  payos_order_code: string | number
  amount: string | number
  payment_status: string
  transaction_ref: string | null
  expires_at: Date | string
  is_expired?: boolean
  order_status: string
  order_code?: string
  package_name?: string
  customer_email?: string | null
  customer_name?: string | null
}

export interface ConfirmSepayPaymentInput {
  paymentCodes: string[]
  amount: number
  transactionRef: string
}

export type SepayIgnoredReason =
  | 'not_incoming'
  | 'unexpected_account'
  | 'payment_code_missing'
  | 'payment_not_found'
  | 'payment_not_pending'
  | 'amount_mismatch'
  | 'payment_expired'
  | 'delivery_plan_locked'
  | 'duplicate_transaction_ref'

export type SepayConfirmOutcome =
  | { kind: 'confirmed'; payment: LockedPaymentRow }
  | { kind: 'duplicate'; payment: LockedPaymentRow }
  | { kind: 'payment_not_found' }
  | { kind: 'payment_not_pending'; payment: LockedPaymentRow }
  | { kind: 'amount_mismatch'; payment: LockedPaymentRow }
  | { kind: 'payment_expired'; payment: LockedPaymentRow }
  | { kind: 'delivery_plan_locked'; payment: LockedPaymentRow; lockedDate: string }
  | { kind: 'duplicate_transaction_ref'; payment: LockedPaymentRow; conflictingPaymentId: string }

export interface SepayWebhookResponse {
  success: true
  received: true
  processed: boolean
  duplicate?: true
  reason?: SepayIgnoredReason
}

export interface SepayPaymentInstruction {
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string | null
  transfer_content: string
  amount: number
  qr_url: string
}
