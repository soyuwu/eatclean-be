import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant, numericValue } from './values'

@Entity('allergens')
@Unique('uq_allergens_1', ['name'])
export class AllergensEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  name!: string
}

@Entity('packages')
@Unique('uq_packages_1', ['code'])
@Check('ck_packages_1', 'price >= 0')
@Check('ck_packages_2', 'kcal_min >= 0')
@Check('ck_packages_3', 'kcal_max >= 0')
@Check('ck_packages_4', 'portion_factor > 0')
@Check('ck_packages_5', "status IN ('ACTIVE', 'INACTIVE')")
@Check('ck_packages_6', 'display_order >= 0')
export class PackagesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  code!: string

  @Column('text')
  name!: string

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  price!: number

  @Column('numeric', { nullable: true, transformer: numericValue })
  kcal_min!: number | null

  @Column('numeric', { nullable: true, transformer: numericValue })
  kcal_max!: number | null

  @Column('numeric', { transformer: numericValue })
  portion_factor!: number

  @Column('text')
  status!: string

  @Column('integer')
  display_order!: number
}

@Entity('package_meal_slots')
@Unique('uq_package_meal_slots_1', ['package_id', 'meal_slot'])
@Check('ck_package_meal_slots_1', "meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')")
@Check('ck_package_meal_slots_2', 'dish_count > 0')
@Check('ck_package_meal_slots_3', 'display_order >= 0')
export class PackageMealSlotsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  package_id!: string

  @ManyToOne('PackagesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'package_id', foreignKeyConstraintName: 'fk_package_meal_slots_package' })
  package_relation?: PackagesEntity | null

  @Column('text')
  meal_slot!: string

  @Column('integer')
  dish_count!: number

  @Column('integer')
  display_order!: number
}

@Entity('dishes')
@Check('ck_dishes_1', 'kcal >= 0')
@Check('ck_dishes_2', 'protein_g >= 0')
@Check('ck_dishes_3', 'carb_g >= 0')
@Check('ck_dishes_4', 'fat_g >= 0')
@Check('ck_dishes_5', 'shelf_life_days > 0')
@Check('ck_dishes_6', 'display_order >= 0')
export class DishesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  name!: string

  @Column('numeric', { transformer: numericValue })
  kcal!: number

  @Column('numeric', { transformer: numericValue })
  protein_g!: number

  @Column('numeric', { transformer: numericValue })
  carb_g!: number

  @Column('numeric', { transformer: numericValue })
  fat_g!: number

  @Column('integer')
  shelf_life_days!: number

  @Column('boolean')
  is_active!: boolean

  @Column('integer')
  display_order!: number
}

@Entity('dish_allergens')
@Unique('uq_dish_allergens_1', ['dish_id', 'allergen_id'])
export class DishAllergensEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  dish_id!: string

  @ManyToOne('DishesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'dish_id', foreignKeyConstraintName: 'fk_dish_allergens_dish' })
  dish_relation?: DishesEntity | null

  @Column('text')
  allergen_id!: string

  @ManyToOne('AllergensEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'allergen_id', foreignKeyConstraintName: 'fk_dish_allergens_allergen' })
  allergen_relation?: AllergensEntity | null
}

@Entity('recipe_items')
@Unique('uq_recipe_items_1', ['dish_id', 'ingredient_id'])
@Check('ck_recipe_items_1', 'qty_per_portion > 0')
export class RecipeItemsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  dish_id!: string

  @ManyToOne('DishesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'dish_id', foreignKeyConstraintName: 'fk_recipe_items_dish' })
  dish_relation?: DishesEntity | null

  @Column('text')
  ingredient_id!: string

  @ManyToOne('IngredientsEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'ingredient_id', foreignKeyConstraintName: 'fk_recipe_items_ingredient' })
  ingredient_relation?: import('./inventory.entities').IngredientsEntity | null

  @Column('numeric', { transformer: numericValue })
  qty_per_portion!: number
}

@Entity('weekly_menus')
@Unique('uq_weekly_menus_1', ['week_start_date'])
export class WeeklyMenusEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('date')
  week_start_date!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  published_at!: string | null

  @Column('text')
  week_label!: string
}

@Entity('menu_items')
@Unique('uq_menu_items_1', ['weekly_menu_id', 'menu_date', 'meal_slot', 'dish_id'])
@Check('ck_menu_items_1', "meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')")
export class MenuItemsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  weekly_menu_id!: string

  @ManyToOne('WeeklyMenusEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'weekly_menu_id', foreignKeyConstraintName: 'fk_menu_items_weekly_menu' })
  weekly_menu_relation?: WeeklyMenusEntity | null

  @Column('date')
  menu_date!: string

  @Column('text')
  meal_slot!: string

  @Column('text')
  dish_id!: string

  @ManyToOne('DishesEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'dish_id', foreignKeyConstraintName: 'fk_menu_items_dish' })
  dish_relation?: DishesEntity | null

  @Column('text')
  weekday_label!: string
}

@Entity('add_on_products')
@Unique('uq_add_on_products_1', ['name'])
@Check('ck_add_on_products_1', 'price >= 0')
@Check('ck_add_on_products_2', 'display_order >= 0')
export class AddOnProductsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  name!: string

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  price!: number

  @Column('boolean')
  is_active!: boolean

  @Column('integer')
  display_order!: number
}

@Entity('delivery_zones')
@Check('ck_delivery_zones_1', 'delivery_fee >= 0')
export class DeliveryZonesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  name!: string

  @Column('text')
  district!: string

  @Column('text', { nullable: true })
  ward!: string | null

  @Column('boolean')
  is_active!: boolean

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue, nullable: true })
  delivery_fee!: number | null
}
