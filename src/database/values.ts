export const numericValue = {
  to: (value: number | null) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
}

export const isoInstant = {
  to: (value: string | null) => value,
  from: (value: Date | null) => value?.toISOString() ?? null,
}
