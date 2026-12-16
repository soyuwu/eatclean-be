import { ConflictException } from '@nestjs/common'
import type { ProductionBatchDetail } from './production-types'

export function businessDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((p) => p.type === type)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function shiftDate(date: string, days: number): string {
  const result = new Date(date + 'T00:00:00Z')
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function requireBatchMaterials(batch: ProductionBatchDetail): void {
  if (!batch.material_requirements.length)
    throw new ConflictException({ code: 'BATCH_RECIPE_MISSING', message: 'Mẻ chưa có định mức nguyên liệu. Cần kiểm tra lại kế hoạch.' })
  const issued = new Map<string, number>()
  for (const lot of batch.material_lots)
    issued.set(lot.ingredient_id, (issued.get(lot.ingredient_id) ?? 0) + lot.used_qty)
  const missing = batch.material_requirements.filter((r) => (issued.get(r.ingredient_id) ?? 0) + 1e-6 < r.required_qty)
  if (missing.length)
    throw new ConflictException({
      code: 'BATCH_MATERIALS_INCOMPLETE', message: 'Chưa xuất đủ nguyên liệu theo định mức cho mẻ nấu.',
      missing_ingredients: missing.map((r) => ({ ingredient_id: r.ingredient_id, required_qty: r.required_qty, issued_qty: issued.get(r.ingredient_id) ?? 0 })),
    })
  if (batch.material_lots.some((l) => !l.expiry_date))
    throw new ConflictException({ code: 'BATCH_LOT_EXPIRY_MISSING', message: 'Lô nguyên liệu chưa có hạn sử dụng.' })
}

export function recordQuality(batch: ProductionBatchDetail, input: { core_temp_c: number; qc_note: string }) {
  if (!['IN_PROGRESS', 'QC_PASSED'].includes(batch.status))
    throw new ConflictException({ code: 'BATCH_NOT_READY_FOR_QC', message: 'Chỉ kiểm tra QC khi mẻ đã bắt đầu sản xuất và chưa chia suất.' })
  requireBatchMaterials(batch)
  const now = new Date()
  const cookedAt = batch.cooked_at ?? now.toISOString()
  const expiry = [
    shiftDate(businessDate(new Date(cookedAt)), batch.shelf_life_days),
    ...batch.material_lots.map((l) => l.expiry_date!),
    ...(batch.expiry_date ? [batch.expiry_date] : []),
  ].sort()[0]
  if (expiry < batch.delivery_date || expiry < businessDate(now))
    throw new ConflictException({
      code: 'BATCH_EXPIRY_BEFORE_DELIVERY',
      message: 'Hạn sử dụng của mẻ không đủ tới ngày giao hoặc mẻ đã hết hạn. Không thể xác nhận QC.',
      expiry_date: expiry, delivery_date: batch.delivery_date,
      earliest_cook_date: shiftDate(batch.delivery_date, -batch.shelf_life_days),
    })
  // The first accepted QC attempt establishes the cooking timestamp, even if the
  // temperature fails. Rechecking must never reset it or extend the batch expiry.
  batch.cooked_at = cookedAt
  batch.qc_checked_at = now.toISOString()
  batch.expiry_date = expiry
  batch.core_temp_c = input.core_temp_c
  batch.qc_note = input.qc_note.trim()
  const passed = input.core_temp_c <= 5
  batch.status = passed ? 'QC_PASSED' : 'IN_PROGRESS'
  return { passed, message: passed ? 'Đã ghi nhận QC.' : 'Nhiệt độ lõi vượt 5°C.' }
}

export function requirePortionable(batch: ProductionBatchDetail): void {
  requireBatchMaterials(batch)
  if (batch.status !== 'QC_PASSED' || !batch.cooked_at || batch.core_temp_c === null || batch.core_temp_c > 5 ||
    !batch.expiry_date || batch.expiry_date < batch.delivery_date || batch.expiry_date < businessDate(new Date()))
    throw new ConflictException({ code: 'BATCH_NOT_READY_FOR_PORTIONING', message: 'Mẻ phải đạt QC và còn hạn sử dụng tới ngày giao trước khi chia suất.' })
}
