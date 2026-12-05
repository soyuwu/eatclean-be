import { DeliveryZonesEntity } from '../database/catalog.entities'
import { Injectable, BadRequestException } from '@nestjs/common'
import { EntityManager } from 'typeorm'
import { DatabaseService } from '../database.service'
import { rows, omit, Row, writeChanges } from '../database/rows'
import { CATALOG_ALLERGENS } from './seed'
import type { AdminCatalogSystemData } from '../admin/catalog-types'

export async function loadCatalog(manager: EntityManager): Promise<AdminCatalogSystemData> {
  const sorted = { order: { display_order: 'ASC' as const } }
  const packages = await rows(manager, 'packages', sorted)
  const slots = await rows(manager, 'package_meal_slots', sorted)
  const dishes = await rows(manager, 'dishes', sorted)
  const allergens = await rows(manager, 'allergens')
  const links = await rows(manager, 'dish_allergens')
  const recipes = await rows(manager, 'recipe_items')
  const ingredients = await rows(manager, 'ingredients')
  const weeks = await rows(manager, 'weekly_menus', { order: { week_start_date: 'ASC' } })
  const items = await rows(manager, 'menu_items', { order: { menu_date: 'ASC', id: 'ASC' } })
  const order = ['BREAKFAST', 'LUNCH', 'DINNER']
  items.sort(
    (a, b) =>
      a.menu_date.localeCompare(b.menu_date) || order.indexOf(a.meal_slot) - order.indexOf(b.meal_slot),
  )
  const data = {
    packages: packages.map((p) => ({
      ...omit(p, 'display_order'),
      meal_slots: slots.filter((s) => s.package_id === p.id).map((s) => omit(s, 'display_order')),
    })),
    add_on_products: (await rows(manager, 'add_on_products', sorted)).map((p) => omit(p, 'display_order')),
    dishes: dishes.map((d) => ({
      ...omit(d, 'display_order'),
      allergen_names: links
        .filter((l) => l.dish_id === d.id)
        .map((l) => allergens.find((a) => a.id === l.allergen_id)!.name),
      recipe_items: recipes
        .filter((r) => r.dish_id === d.id)
        .map((r) => {
          const ingredient = ingredients.find((i) => i.id === r.ingredient_id)!
          return {
            ingredient_id: ingredient.id,
            ingredient_name: ingredient.name,
            unit: ingredient.unit,
            qty_per_portion: r.qty_per_portion,
          }
        }),
    })),
    weekly_menus: weeks.map((w) => ({
      ...w,
      menu_items: items.filter((i) => i.weekly_menu_id === w.id).map((i) => omit(i, 'weekly_menu_id')),
    })),
    delivery_zones: (await rows(manager, 'delivery_zones', { order: { id: 'ASC' } })).map((z) =>
      omit(z, 'delivery_fee'),
    ),
    users: [],
    system_settings: await rows(manager, 'system_settings', { order: { id: 'ASC' } }),
  }
  return data as unknown as AdminCatalogSystemData
}

function catalogRows(c: AdminCatalogSystemData) {
  const sorted = (list: Row[]) => list.map((row, display_order) => ({ ...row, display_order }))
  const allergens = c.dishes.flatMap((d) =>
    d.allergen_names.map((name) => ({
      id: CATALOG_ALLERGENS.find((a) => a.name === name)?.id ?? name,
      name,
    })),
  )
  const ingredients = c.dishes.flatMap((d) =>
    d.recipe_items.map((r) => ({ id: r.ingredient_id, name: r.ingredient_name, unit: r.unit })),
  )
  return {
    allergens: [...new Map(allergens.map((a) => [a.id, a])).values()],
    ingredients: [...new Map(ingredients.map((i) => [i.id, i])).values()],
    packages: sorted(c.packages),
    package_meal_slots: c.packages.flatMap((p) =>
      p.meal_slots.map((s, display_order) => ({
        ...s,
        package_id: p.id,
        display_order,
        id: (s as Row).id ?? p.id + '-' + s.meal_slot,
      })),
    ),
    dishes: sorted(c.dishes),
    add_on_products: sorted(c.add_on_products),
    dish_allergens: c.dishes.flatMap((d) =>
      d.allergen_names.map((name) => {
        const allergen_id = allergens.find((a) => a.name === name)!.id
        return { id: d.id + '-' + allergen_id, dish_id: d.id, allergen_id }
      }),
    ),
    recipe_items: c.dishes.flatMap((d) =>
      d.recipe_items.map((r) => ({
        id: d.id + '-' + r.ingredient_id,
        dish_id: d.id,
        ingredient_id: r.ingredient_id,
        qty_per_portion: r.qty_per_portion,
      })),
    ),
    weekly_menus: c.weekly_menus,
    menu_items: c.weekly_menus.flatMap((w) => w.menu_items.map((i) => ({ ...i, weekly_menu_id: w.id }))),
    delivery_zones: c.delivery_zones,
    system_settings: c.system_settings,
  }
}

@Injectable()
export class CatalogRepository {
  constructor(private readonly db: DatabaseService) {}
  read(manager?: EntityManager) {
    return manager ? loadCatalog(manager) : this.db.source.transaction('REPEATABLE READ', loadCatalog)
  }
  allergens(manager = this.db.source.manager) {
    return rows(manager, 'allergens', { order: { id: 'ASC' } }) as Promise<import('./types').Allergen[]>
  }
  async fee(id: string, manager = this.db.source.manager) {
    if (!id) return undefined
    const zone = await manager.findOneBy(DeliveryZonesEntity, { id, is_active: true })
    return zone?.delivery_fee ?? undefined
  }
  async edit<T>(apply: (catalog: AdminCatalogSystemData) => T) {
    return this.db.operationsTransaction(async (manager) => {
      const catalog = await loadCatalog(manager)
      const before = catalogRows(structuredClone(catalog))
      const result = apply(catalog)
      const after = catalogRows(catalog)
      for (const table of ['ingredients', 'allergens'] as const) {
        for (const row of after[table]) {
          const existing = await manager.findOneBy<Row>(table, { id: row.id })
          if (!existing) await manager.insert(table, row)
          else if (existing.name !== row.name || ('unit' in row && existing.unit !== row.unit)) {
            throw new BadRequestException('Conflicting reference name or unit')
          }
        }
      }
      for (const table of Object.keys(after) as (keyof typeof after)[]) {
        if (table !== 'ingredients' && table !== 'allergens')
          await writeChanges(manager, table, before[table], after[table])
      }
      return result
    })
  }
}
