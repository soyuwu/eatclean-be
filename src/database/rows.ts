import { isDeepStrictEqual } from 'node:util'
import type { EntityManager, FindManyOptions, ObjectLiteral } from 'typeorm'

export type Row = ObjectLiteral

// Plain objects exclude relation properties and column initializers from DTO projections.
export async function rows(
  manager: EntityManager,
  table: string,
  options: FindManyOptions = {},
): Promise<Row[]> {
  const records = await manager.find(table, options)
  return records.map((record) =>
    Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)),
  )
}

export function omit(row: Row, ...keys: string[]): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)))
}

// Apply a delta for a single table and a caller-selected set of rows. The caller owns
// the transaction and locks. Only explicitly mapped entity columns are writable.
export async function writeChanges(manager: EntityManager, table: string, before: Row[], after: Row[]) {
  const repository = manager.getRepository(table)
  const key = repository.metadata.primaryColumns[0].propertyName
  const previous = new Map(before.map((row) => [row[key], row]))
  const present = new Set(after.map((row) => row[key]))
  for (const id of previous.keys()) if (!present.has(id)) await repository.delete(id)
  for (const row of after) {
    const original = previous.get(row[key])
    const changed = Object.fromEntries(
      repository.metadata.columns
        .map((column) => column.propertyName)
        .filter(
          (name) => row[name] !== undefined && (!original || !isDeepStrictEqual(original[name], row[name])),
        )
        .map((name) => [name, row[name]]),
    )
    if (!original) await repository.insert(changed)
    else if (Object.keys(changed).length) await repository.update(row[key], changed)
  }
}
