import { Injectable, NotFoundException } from '@nestjs/common'
import type { EntityManager } from 'typeorm'
import { CatalogRepository } from './catalog.repository'
import { ADD_ON_PRODUCTS } from './add-ons'
import { CATALOG_DISHES, CATALOG_PACKAGES } from './seed'
import type { DishDetail, MealCatalogResponse, PackageDetail, WeeklyMenuDay } from './types'

@Injectable()
export class CatalogService {
  constructor(private readonly repository: CatalogRepository) {}
  async snapshot(manager?: EntityManager) {
    const c = await this.repository.read(manager)
    const allergens = await this.repository.allergens(manager)
    const dishes: DishDetail[] = c.dishes
      .filter((d) => d.is_active)
      .map((d) => {
        const ref = CATALOG_DISHES.find((i) => i.id === d.id)
        return {
          id: d.id,
          name: d.name,
          kcal: d.kcal,
          protein_g: d.protein_g,
          carb_g: d.carb_g,
          fat_g: d.fat_g,
          shelf_life_days: d.shelf_life_days,
          is_active: d.is_active,
          image_url: ref?.image_url ?? '/images/hero-meal.jpg',
          description: ref?.description ?? '',
          tags: ref?.tags ?? [],
          allergens: d.allergen_names.map(
            (name) => allergens.find((a) => a.name === name) ?? { id: name, name },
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
          meal_slots: p.meal_slots.map((s) => ({
            ...s,
            id: (s as { id?: string }).id ?? p.id + '-' + s.meal_slot,
            package_id: p.id,
          })),
        }
      })
    const catalog: MealCatalogResponse = {
      allergens,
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
        unit_label: 'Suất',
        image_url: '/images/addon-juice.jpg',
        ...ADD_ON_PRODUCTS.find((a) => a.id === p.id),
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
  async quote(zoneId: string, manager?: EntityManager) {
    const fee = await this.repository.fee(zoneId, manager)
    if (fee === undefined) throw new NotFoundException('Unknown delivery zone')
    return { delivery_fee_per_day: fee, total_delivery_fee: fee * 5 }
  }
}
