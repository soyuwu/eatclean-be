import type { DataSource, EntityManager, EntityTarget, ObjectLiteral } from 'typeorm'
import { randomUUID } from 'node:crypto'
import { hashPassword } from '../auth/credentials'
import {
  CATALOG_ALLERGENS,
  CATALOG_DISHES,
  CATALOG_PACKAGES,
  CATALOG_ZONES,
  buildWeeklyMenus,
} from '../catalog/seed'
import { ADD_ON_PRODUCTS, ZONE_DELIVERY_FEES } from '../catalog/add-ons'
import { requireIsolatedDatabase } from './isolation'
import { SEED_RECIPES } from '../catalog/seed-recipes'

export const roleNames = {
  CUSTOMER: 'Khách hàng',
  ADMIN: 'Quản trị viên',
  CSKH: 'CSKH',
  WAREHOUSE: 'Kho',
  KITCHEN: 'Bếp',
  PACKER: 'Đóng gói',
}

async function insert(manager: EntityManager, table: EntityTarget<ObjectLiteral>, rows: ObjectLiteral[]) {
  if (rows.length) await manager.createQueryBuilder().insert().into(table).values(rows).orIgnore().execute()
}

async function seedRecipes(manager: EntityManager) {
  for (const dish of CATALOG_DISHES) {
    const stored = await manager.findOneBy<ObjectLiteral>('dishes', { id: dish.id })
    // Do not overwrite recipes or attach a demo recipe to a dish renamed by an operator.
    if (stored?.name !== dish.name || await manager.countBy('recipe_items', { dish_id: dish.id })) continue
    for (const [name, qty_per_portion] of SEED_RECIPES[dish.id]) {
      await insert(manager, 'ingredients', [{ id: randomUUID(), name, unit: 'kg' }])
      const ingredient = await manager.findOneByOrFail<ObjectLiteral>('ingredients', { name })
      if (ingredient.unit !== 'kg')
        throw new Error(`Cannot seed recipe: ingredient ${name} must use kg; existing unit is ${ingredient.unit}`)
      await insert(manager, 'recipe_items', [{
        id: `${dish.id}-${ingredient.id}`,
        dish_id: dish.id,
        ingredient_id: ingredient.id,
        qty_per_portion,
      }])
    }
  }
}

export async function seed(
  source: DataSource,
  date: Date,
  admin?: { email: string; password: string },
  options: { includeSampleRecipes?: boolean; publishMenus?: boolean } = {},
) {
  const includeSampleRecipes = options.includeSampleRecipes ?? (process.env.NODE_ENV !== 'production')
  const publishMenus = options.publishMenus ?? (process.env.NODE_ENV !== 'production')
  await source.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(312, 2)')
    if (admin) {
      await requireIsolatedDatabase(manager)
      if (!/^\S+@\S+\.\S+$/.test(admin.email) || admin.password.length < 8)
        throw new Error('Invalid development admin credentials')
    }
    await insert(
      manager,
      'roles',
      Object.entries(roleNames).map(([code, name]) => ({ id: code.toLowerCase(), code, name })),
    )
    await insert(manager, 'allergens', CATALOG_ALLERGENS)
    await insert(
      manager,
      'delivery_zones',
      CATALOG_ZONES.map((z) => ({ ...z, delivery_fee: ZONE_DELIVERY_FEES[z.id] ?? null })),
    )
    await insert(
      manager,
      'packages',
      CATALOG_PACKAGES.map((p, display_order) => ({ ...p, display_order })),
    )
    await insert(
      manager,
      'package_meal_slots',
      CATALOG_PACKAGES.flatMap((p) => p.meal_slots.map((s, display_order) => ({ ...s, display_order }))),
    )
    await insert(
      manager,
      'dishes',
      CATALOG_DISHES.map((d, display_order) => ({ ...d, display_order })),
    )
    await insert(
      manager,
      'dish_allergens',
      CATALOG_DISHES.flatMap((d) =>
        d.allergens.map((a) => ({ id: d.id + '-' + a.id, dish_id: d.id, allergen_id: a.id })),
      ),
    )
    if (includeSampleRecipes) await seedRecipes(manager)
    await insert(
      manager,
      'add_on_products',
      ADD_ON_PRODUCTS.map((p, display_order) => ({ ...p, display_order })),
    )
    await insert(manager, 'system_settings', [
      {
        id: 'cutoff',
        setting_key: 'CUTOFF_TIME',
        setting_value: '23:59',
        description: 'Giờ chốt kế hoạch ngày giao',
      },
      {
        id: 'waste',
        setting_key: 'BOM_WASTE_PCT',
        setting_value: '0',
        description: 'Tỷ lệ hao hụt khi tính nguyên liệu (%)',
      },
    ])
    await insert(manager, 'carriers', [
      { id: 'simulation', code: 'SIMULATED', name: 'Mô phỏng nội bộ', is_active: true },
    ])
    const recipeDishIds = new Set((await manager.find('recipe_items')).map((r) => r.dish_id))
    const readyDishIds = new Set((await manager.find('dishes'))
      .filter((d) => recipeDishIds.has(d.id) && d.kcal > 0 && (d.protein_g > 0 || d.carb_g > 0 || d.fat_g > 0))
      .map((d) => d.id))
    for (const menu of buildWeeklyMenus(date)) {
      // Leave published menus (including user edits) untouched on repeat initialization.
      if (await manager.countBy('weekly_menus', { id: menu.id })) continue
      const ready = menu.days.every((d) => d.items.every((i) => readyDishIds.has(i.dish.id)))
      await insert(manager, 'weekly_menus', [{
        ...menu,
        published_at: ready && publishMenus ? menu.published_at : null,
      }])
      await insert(
        manager,
        'menu_items',
        menu.days.flatMap((d) =>
          d.items.map((i) => ({
            id: i.id,
            weekly_menu_id: menu.id,
            menu_date: d.menu_date,
            weekday_label: d.weekday_label,
            meal_slot: i.meal_slot,
            dish_id: i.dish.id,
          })),
        ),
      )
    }
    if (admin && !(await manager.countBy('users', { email: admin.email }))) {
      const id = randomUUID()
      await manager.insert('users', {
        id,
        email: admin.email,
        role_id: 'admin',
        password_hash: await hashPassword(admin.password),
        full_name: 'Development administrator',
        phone: null,
        status: 'ACTIVE',
      })
      await manager.insert('customer_profiles', { id: randomUUID(), user_id: id })
    }
  })
}
