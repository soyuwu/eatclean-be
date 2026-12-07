export interface SepayWebhookEvent {
  id: string | number
  accountNumber: string
  code?: string | number | null
  content?: string | null
  transferType: string
  transferAmount: number | string
  referenceCode?: string | null
}
