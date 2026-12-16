export interface RatioMetric {
  numerator: number
  denominator: number
  rate_pct: number | null
}

export function ratioMetric(numerator: number, denominator: number): RatioMetric {
  return {
    numerator,
    denominator,
    rate_pct: denominator <= 0 ? null : (numerator / denominator) * 100,
  }
}

export function averageMetric(numerator: number, denominator: number): number | null {
  return denominator <= 0 ? null : numerator / denominator
}

export function rollingStart(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() - days + 1)
  return value.toISOString().slice(0, 10)
}

export function nextBusinessDays(date: string, count = 5): string[] {
  const day = new Date(`${date}T00:00:00.000Z`)
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return []
  const result: string[] = []
  while (result.length < count) {
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) result.push(day.toISOString().slice(0, 10))
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return result
}
