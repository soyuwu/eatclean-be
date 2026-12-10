export interface MailMessage {
  to: string
  subject: string
  text: string
  html?: string
}

export interface PasswordResetMailData {
  to: string
  resetUrl: string
  expiresInMinutes?: number
}

export interface PaymentConfirmedMailData {
  to: string
  customerName?: string | null
  orderCode: string
  packageName: string
  amount: number
  transactionRef: string
}
