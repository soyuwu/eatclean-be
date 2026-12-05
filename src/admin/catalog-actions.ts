import { BadRequestException,NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { addDays,toIsoDate } from '../catalog/schedule'
import type { MealSlot } from '../catalog/types'
import { validateRequest } from '../validation/request-validation'
import type { AdminAddOnItem,AdminCatalogSystemData,AdminDishItem,AdminPackageItem,AdminWeeklyMenuItem,RecipeItemRow,SystemSettingItem } from './catalog-types'
import { CatalogNameDto,PackageNameDto } from './catalog.dto'
import { RecipeDto } from './recipe.dto'
const SLOTS: MealSlot[] = ['BREAKFAST','LUNCH','DINNER']
const WEEKDAY_NAMES = ['T2','T3','T4','T5','T6']

export interface UpsertAdminPackagePayload {
  id?: string
  code: string
  name: string
  price: number
  kcal_min: number | null
  kcal_max: number | null
  portion_factor: number
  status: 'ACTIVE' | 'INACTIVE'
}

export function upsertAdminPackage(data: AdminCatalogSystemData, payload: UpsertAdminPackagePayload,): AdminPackageItem {
  validateRequest(PackageNameDto, payload, 'Invalid package')
  if ( !Number.isSafeInteger(payload.price) || payload.price > 999999999999 || payload.price < 0 || !Number.isFinite(payload.portion_factor) || payload.portion_factor <= 0 || !['ACTIVE','INACTIVE'].includes(payload.status)) throw new BadRequestException('Invalid package')

  const codeUpper = payload.code.trim().toUpperCase()
  if (payload.id) {
    const target = data.packages.find((p) => p.id === payload.id)
    if (!target) throw new BadRequestException('Không tìm thấy gói ăn.')
    target.code = codeUpper
    target.name = payload.name.trim()
    target.price = payload.price
    target.kcal_min = payload.kcal_min
    target.kcal_max = payload.kcal_max
    target.portion_factor = payload.portion_factor
    target.status = payload.status
  
    return target
  }
  const created: AdminPackageItem = {
    id: `pkg-${randomUUID()}`,
    code: codeUpper,
    name: payload.name.trim(),
    price: payload.price,
    kcal_min: payload.kcal_min,
    kcal_max: payload.kcal_max,
    portion_factor: payload.portion_factor,
    status: payload.status,
    meal_slots: [
      { meal_slot: 'LUNCH', dish_count: 1 },
      { meal_slot: 'DINNER', dish_count: 1 },
    ],
  }
  data.packages.unshift(created)

  return created
}

export interface UpsertAdminAddOnPayload {
  id?: string
  name: string
  price: number
  is_active: boolean
}

export function upsertAdminAddOn(data: AdminCatalogSystemData, payload: UpsertAdminAddOnPayload): AdminAddOnItem {
  validateRequest(CatalogNameDto, payload, 'Invalid add-on')
  if (!Number.isSafeInteger(payload.price) || payload.price > 999999999999 || payload.price < 0 || typeof payload.is_active !== 'boolean') throw new BadRequestException('Invalid add-on')

  if (payload.id) {
    const target = data.add_on_products.find((a) => a.id === payload.id)
    if (!target) throw new BadRequestException('Không tìm thấy sản phẩm bán kèm.')
    target.name = payload.name.trim()
    target.price = payload.price
    target.is_active = payload.is_active
  
    return target
  }
  const created: AdminAddOnItem = {
    id: `addon-${randomUUID()}`,
    name: payload.name.trim(),
    price: payload.price,
    is_active: payload.is_active,
  }
  data.add_on_products.unshift(created)

  return created
}

export interface UpsertAdminDishPayload {
  id?: string
  name: string
  kcal: number
  protein_g: number
  carb_g: number
  fat_g: number
  shelf_life_days: number
  allergen_names: string[]
  is_active: boolean
}

export function upsertAdminDish(data: AdminCatalogSystemData, payload: UpsertAdminDishPayload): AdminDishItem {
  validateRequest(CatalogNameDto, payload, 'Invalid dish')
  if (!Array.isArray(payload.allergen_names) || ![payload.kcal,payload.protein_g,payload.carb_g,payload.fat_g,payload.shelf_life_days].every(n=>Number.isFinite(n) && n>=0)) throw new BadRequestException('Invalid dish')

  if (payload.id) {
    const target = data.dishes.find((d) => d.id === payload.id)
    if (!target) throw new BadRequestException('Không tìm thấy món ăn.')
    target.name = payload.name.trim()
    target.kcal = payload.kcal
    target.protein_g = payload.protein_g
    target.carb_g = payload.carb_g
    target.fat_g = payload.fat_g
    target.shelf_life_days = payload.shelf_life_days
    target.allergen_names = payload.allergen_names
    target.is_active = payload.is_active
  
    return target
  }
  const created: AdminDishItem = {
    id: `dish-${randomUUID()}`,
    name: payload.name.trim(),
    kcal: payload.kcal,
    protein_g: payload.protein_g,
    carb_g: payload.carb_g,
    fat_g: payload.fat_g,
    shelf_life_days: payload.shelf_life_days,
    is_active: payload.is_active,
    allergen_names: payload.allergen_names,
    recipe_items: [],
  }
  data.dishes.unshift(created)

  return created
}

export function saveDishRecipe(data: AdminCatalogSystemData, dish_id: string,
  recipe_items: RecipeItemRow[],): void {
  validateRequest(RecipeDto, {recipe_items}, 'Invalid recipe')
  if (recipe_items.some(item => !item.ingredient_id)) throw new BadRequestException('Invalid recipe')

  const dish = data.dishes.find((d) => d.id === dish_id)
  if (!dish) throw new BadRequestException('Không tìm thấy món ăn.')
  dish.recipe_items = recipe_items

  return
}

export interface UpsertWeeklyMenuPayload {
  id?: string
  week_start_date: string
  week_label: string
  slot_dish_map: Record<string, string> // key: `${dayIndex}-${meal_slot}` -> dish_id
}

function findMenuDishViolations(
  menuItems: AdminWeeklyMenuItem['menu_items'],
  dishes: AdminDishItem[],
): string[] {
  const dishMap = new Map(dishes.map((d) => [d.id, d]))
  const issues = new Set<string>()
  for (const mi of menuItems) {
    const dish = dishMap.get(mi.dish_id)
    if (!dish) {
      issues.add('Món ăn không tồn tại')
      continue
    }
    const missingRecipe = dish.recipe_items.length === 0
    const missingNutrition =
      dish.kcal <= 0 || (dish.protein_g <= 0 && dish.carb_g <= 0 && dish.fat_g <= 0)
    if (missingRecipe || missingNutrition) {
      const reasons: string[] = []
      if (missingRecipe) reasons.push('thiếu công thức định lượng')
      if (missingNutrition) reasons.push('thiếu chỉ số kcal/macro')
      issues.add(`${dish.name} (${reasons.join(', ')})`)
    }
  }
  return Array.from(issues)
}

export function upsertWeeklyMenu(data: AdminCatalogSystemData, payload: UpsertWeeklyMenuPayload,): AdminWeeklyMenuItem {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.week_start_date) || new Date(payload.week_start_date).getUTCDay()!==1 || typeof payload.week_label !== 'string' || !payload.slot_dish_map || Object.values(payload.slot_dish_map).some(id=>!data.dishes.some(d=>d.id===id))) throw new BadRequestException('Invalid menu')

  const [y, m, d] = payload.week_start_date.split('-').map(Number)
  const startDate = new Date(y, (m || 1) - 1, d || 1)
  const fallbackDishId = data.dishes[0]?.id ?? ''

  const formatShort = (date: Date) =>
    `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`

  const menuItems: AdminWeeklyMenuItem['menu_items'] = []
  for (let dayIdx = 0; dayIdx < 5; dayIdx += 1) {
    const dateObj = addDays(startDate, dayIdx)
    const iso = toIsoDate(dateObj)
    for (const slot of SLOTS) {
      const chosenDishId = payload.slot_dish_map[`${dayIdx}-${slot}`] || fallbackDishId
      menuItems.push({
        id: `mi-${randomUUID()}-${dayIdx}-${slot}`,
        menu_date: iso,
        weekday_label: `${WEEKDAY_NAMES[dayIdx]} · ${formatShort(dateObj)}`,
        meal_slot: slot,
        dish_id: chosenDishId,
      })
    }
  }

  if (payload.id) {
    const target = data.weekly_menus.find((w) => w.id === payload.id)
    if (!target) throw new BadRequestException('Không tìm thấy thực đơn tuần.')
    if (target.published_at) {
      const violations = findMenuDishViolations(menuItems, data.dishes)
      if (violations.length > 0) {
        throw new BadRequestException(
          `Không thể lưu thực đơn đang công bố do còn món chưa đạt chuẩn: ${violations.join('; ')}.`,
        )
      }
    }
    target.week_start_date = payload.week_start_date
    target.week_label = payload.week_label.trim()
    target.menu_items = menuItems
  
    return target
  }

  const created: AdminWeeklyMenuItem = {
    id: `wm-${randomUUID()}`,
    week_start_date: payload.week_start_date,
    week_label: payload.week_label.trim(),
    published_at: null,
    menu_items: menuItems,
  }
  data.weekly_menus.push(created)

  return created
}

export function publishWeeklyMenu(data: AdminCatalogSystemData, weekly_menu_id: string): void {
  const menu = data.weekly_menus.find((w) => w.id === weekly_menu_id)
  if (!menu) throw new BadRequestException('Không tìm thấy thực đơn tuần.')

  const violations = findMenuDishViolations(menu.menu_items, data.dishes)
  if (violations.length > 0) {
    throw new BadRequestException(`Không thể công bố thực đơn: ${violations.join('; ')}.`)
  }

  menu.published_at = new Date().toISOString()

  return
}

export function updateSystemSetting(data: AdminCatalogSystemData, setting_id: string,
  setting_value: string,): SystemSettingItem {
  const target = data.system_settings.find((s) => s.id === setting_id)
  if (!target) throw new BadRequestException('Không tìm thấy tham số hệ thống.')
  if (!setting_value.trim()) throw new BadRequestException('Giá trị tham số không được để trống.')
  target.setting_value = setting_value.trim()

  return target
}

export function toggleZoneActive(data: AdminCatalogSystemData, zone_id: string): void {
  if (!data.delivery_zones.some(z=>z.id===zone_id)) throw new NotFoundException()

  const zone = data.delivery_zones.find((z) => z.id === zone_id)
  if (zone) {
    zone.is_active = !zone.is_active
  
  }
  return
}

