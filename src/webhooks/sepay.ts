import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { timingSafeEqual } from 'node:crypto'
import type { NormalizedSepayEvent, SepayPaymentInstruction, SepayWebhookEvent } from './sepay.types'

const MAX_PG_BIGINT = 9223372036854775807n

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function sepayTransferPrefix(configuredPrefix = process.env.SEPAY_TRANSFER_PREFIX) {
  return (configuredPrefix?.trim() || 'DH').toUpperCase()
}

export function isValidPgBigInt(digits: string) {
  if (!/^\d{1,19}$/.test(digits)) return false
  const parsed = BigInt(digits)
  return parsed > 0n && parsed <= MAX_PG_BIGINT
}

export function verifySepayAuthorization(
  header: string | undefined,
  configuredSecret = process.env.SEPAY_WEBHOOK_API_KEY,
) {
  const secret = configuredSecret?.trim()
  if (!secret) throw new ServiceUnavailableException('SePay webhook authentication is not configured')

  const match = header?.trim().match(/^Apikey\s+(.+)$/i)
  const supplied = Buffer.from(match?.[1]?.trim() ?? '')
  const expected = Buffer.from(secret)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    throw new UnauthorizedException()
}

export function normalizeSepayEvent(event: SepayWebhookEvent): NormalizedSepayEvent {
  return {
    id: typeof event.id === 'string' ? event.id.trim() : String(event.id),
    accountNumber: event.accountNumber.trim(),
    subAccount: event.subAccount?.trim() || null,
    code: event.code ?? null,
    content: event.content ?? null,
    transferType: event.transferType.trim().toLowerCase(),
    transferAmount: Number(typeof event.transferAmount === 'string' ? event.transferAmount.trim() : event.transferAmount),
    referenceCode: event.referenceCode?.trim() || null,
  }
}

export function extractPaymentCodes(
  event: Pick<SepayWebhookEvent, 'code' | 'content'>,
  configuredPrefix = process.env.SEPAY_TRANSFER_PREFIX,
): string[] {
  const prefix = sepayTransferPrefix(configuredPrefix)
  const fromCode: string[] = []
  const fromContent: string[] = []

  if (typeof event.code === 'string' || typeof event.code === 'number') {
    const value = String(event.code).trim().toUpperCase()
    if (isValidPgBigInt(value)) fromCode.push(value)
    else if (value.startsWith(prefix)) {
      const suffix = value.slice(prefix.length)
      if (isValidPgBigInt(suffix)) fromCode.push(suffix)
    }
  }

  if (typeof event.content === 'string') {
    const value = event.content.trim().toUpperCase()
    if (isValidPgBigInt(value)) fromContent.push(value)
    else if (value) {
      const pattern = new RegExp(`(?:^|[^A-Z0-9])${escapeRegExp(prefix)}[-\\s]?(\\d{1,19})(?!\\d)`, 'g')
      for (const match of value.matchAll(pattern)) {
        if (isValidPgBigInt(match[1])) fromContent.push(match[1])
      }
    }
  }

  // Prefer a full code found in content when SePay's auto-extracted code is a truncated prefix of it.
  const ordered =
    fromCode.length === 1 && fromContent.some((code) => code.length > fromCode[0].length && code.startsWith(fromCode[0]))
      ? [...fromContent, ...fromCode]
      : [...fromCode, ...fromContent]

  return [...new Set(ordered)]
}

export function buildTransactionRef(event: Pick<NormalizedSepayEvent, 'id' | 'referenceCode'>) {
  return event.referenceCode || `SEPAY-${event.id}`
}

export function buildSepayPaymentInstruction(
  payment: { payos_order_code: number; amount: number },
  config: {
    accountNumber?: string
    bankCode?: string
    accountName?: string
    transferPrefix?: string
  } = {
    accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
    bankCode: process.env.SEPAY_BANK_CODE,
    accountName: process.env.SEPAY_ACCOUNT_NAME,
    transferPrefix: process.env.SEPAY_TRANSFER_PREFIX,
  },
): SepayPaymentInstruction | null {
  const accountNumber = config.accountNumber?.trim()
  const bankCode = config.bankCode?.trim()
  if (!accountNumber || !bankCode) return null

  const transferContent = `${sepayTransferPrefix(config.transferPrefix)}${payment.payos_order_code}`
  const params = new URLSearchParams({
    acc: accountNumber,
    bank: bankCode,
    amount: String(payment.amount),
    des: transferContent,
    template: 'compact',
  })
  return {
    bank_code: bankCode,
    bank_name: bankCode,
    account_number: accountNumber,
    account_name: config.accountName?.trim() || null,
    transfer_content: transferContent,
    amount: payment.amount,
    qr_url: `https://qr.sepay.vn/img?${params.toString()}`,
  }
}
