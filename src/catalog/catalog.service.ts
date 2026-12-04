import { Injectable, NotFoundException } from '@nestjs/common'
import { OperationsRepository } from '../operations/operations.repository'
import { ADD_ON_PRODUCTS, ZONE_DELIVERY_FEES } from './add-ons'
import { buildCatalog, CATALOG_DISHES, CATALOG_PACKAGES } from './seed'
import type { DishDetail, MealCatalogResponse, PackageDetail, WeeklyMenuDay } from './types'

@Injectable()
export class CatalogService {
  constructor(private readonly ops: OperationsRepository) {}
  async snapshot() {
    const state = await this.ops.read()
    const c = state.catalog
    const base = buildCatalog()
    if (!c) return { catalog: base, dishes: CATALOG_DISHES, addons: ADD_ON_PRODUCTS }
    const dishes: DishDetail[] = c.dishes
      .filter((d) => d.is_active)
      .map((d) => {
        const ref = CATALOG_DISHES.find((i) => i.id === d.id)
        return {
          ...d,
          image_url: ref?.image_url ?? '/images/hero-meal.jpg',
          description: ref?.description ?? '',
          tags: ref?.tags ?? [],
          allergens: d.allergen_names.map(
            (name) => base.allergens.find((a) => a.name === name) ?? { id: name, name },
          ),
        }
      })
    const packages: PackageDetail[] = c.packages
      .filter((p) => p.status === 'ACTIVE')
      .map((p) => {
        const ref = CATALOG_PACKAGES.find((i) => i.id === p.id)
        return {
          ...p,
          image_url: ref?.image_url ?? '/images/pkg-fit3.jpg',
          summary: ref?.summary ?? p.name,
          badge_label: ref?.badge_label ?? 'Gói 5 ngày',
          badge_tone: ref?.badge_tone ?? 'brand',
          category: ref?.category ?? 'MAINTAIN',
          is_featured: ref?.is_featured ?? false,
          total_meals: p.meal_slots.reduce((n, s) => n + 5 * s.dish_count, 0),
          meal_slots: p.meal_slots.map((s) => ({ ...s, id: p.id + '-' + s.meal_slot, package_id: p.id })),
        }
      })
    const catalog: MealCatalogResponse = {
      ...base,
      packages,
      delivery_zones: c.delivery_zones.filter((z) => z.is_active),
      weekly_menus: c.weekly_menus
        .filter((w) => w.published_at)
        .map((w) => {
          const days = new Map<string, WeeklyMenuDay>()
          for (const i of w.menu_items) {
            const dish = dishes.find((d) => d.id === i.dish_id)
            if (!dish) continue
            const day = days.get(i.menu_date) ?? {
              menu_date: i.menu_date,
              weekday_label: i.weekday_label,
              items: [],
            }
            day.items.push({ id: i.id, meal_slot: i.meal_slot, dish })
            days.set(i.menu_date, day)
          }
          return {
            id: w.id,
            week_label: w.week_label,
            week_start_date: w.week_start_date,
            published_at: w.published_at,
            days: [...days.values()],
          }
        }),
    }
    const addons = c.add_on_products
      .filter((p) => p.is_active)
      .map((p) => ({
        ...ADD_ON_PRODUCTS.find((a) => a.id === p.id),
        unit_label: 'Suất',
        image_url: '/images/addon-juice.jpg',
        ...p,
      }))
    return { catalog, dishes, addons }
  }
  async getCatalog() {
    return (await this.snapshot()).catalog
  }
  async getPackages(featured: boolean) {
    return (await this.getCatalog()).packages.filter((p) => !featured || p.is_featured)
  }
  async getZones() {
    return (await this.getCatalog()).delivery_zones
  }
  async getAddOns() {
    return (await this.snapshot()).addons
  }
  async quote(zoneId: string) {
    const fee = ZONE_DELIVERY_FEES[zoneId]
    if (fee === undefined || !(await this.getZones()).some((z) => z.id === zoneId))
      throw new NotFoundException('Unknown delivery zone')
    return { delivery_fee_per_day: fee, total_delivery_fee: fee * 5 }
  }
}
