import { IsOptional, IsString, Matches, MaxLength, ValidateBy } from 'class-validator'
import type { SepayWebhookEvent } from './sepay.types'

function isValidSepayId(value: unknown) {
  return (
    (typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value.trim())) ||
    (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
  )
}

function isValidSepayAmount(value: unknown) {
  return (
    (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === 'string' && /^\d+$/.test(value.trim()))
  )
}

function isValidSepayCode(value: unknown) {
  return typeof value === 'string' || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
}

export class SepayWebhookDto implements SepayWebhookEvent {
  @ValidateBy({ name: 'sepayId', validator: { validate: isValidSepayId } })
  id!: string | number

  @IsOptional()
  @IsString()
  gateway?: string | null

  @IsOptional()
  @IsString()
  transactionDate?: string | null

  @IsString()
  @Matches(/\S/)
  accountNumber!: string

  @IsOptional()
  @IsString()
  subAccount?: string | null

  @IsOptional()
  @ValidateBy({ name: 'sepayCode', validator: { validate: isValidSepayCode } })
  code?: string | number | null

  @IsOptional()
  @IsString()
  content?: string | null

  @IsString()
  @Matches(/\S/)
  transferType!: string

  @IsOptional()
  @IsString()
  description?: string | null

  @ValidateBy({ name: 'sepayAmount', validator: { validate: isValidSepayAmount } })
  transferAmount!: number | string

  @IsOptional()
  @IsString()
  @MaxLength(255)
  referenceCode?: string | null
}
