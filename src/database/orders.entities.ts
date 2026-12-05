import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant, numericValue } from './values'

@Entity('orders')
@Unique('uq_orders_1', ['order_code'])
@Check('ck_orders_1', 'package_price >= 0')
@Check('ck_orders_2', 'custom_count BETWEEN 0 AND 3')
@Check('ck_orders_3', "status IN ('PLACED', 'CONFIRMED', 'IN_FULFILLMENT', 'COMPLETED', 'CANCELLED')")
export class OrdersEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_code!: string

  @Column('text')
  customer_profile_id!: string

  @ManyToOne('CustomerProfilesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'customer_profile_id', foreignKeyConstraintName: 'fk_orders_customer_profile' })
  customer_profile_relation?: import('./account.entities').CustomerProfilesEntity | null

  @Column('text')
  package_id!: string

  @ManyToOne('PackagesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'package_id', foreignKeyConstraintName: 'fk_orders_package' })
  package_relation?: import('./catalog.entities').PackagesEntity | null

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  package_price!: number

  @Column('text')
  ship_to_name!: string

  @Column('text')
  ship_to_phone!: string

  @Column('text')
  ship_to_address!: string

  @Column('text')
  delivery_zone_id!: string

  @ManyToOne('DeliveryZonesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'delivery_zone_id', foreignKeyConstraintName: 'fk_orders_delivery_zone' })
  delivery_zone_relation?: import('./catalog.entities').DeliveryZonesEntity | null

  @Column('integer')
  custom_count!: number

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  allergen_confirmed_at!: string | null

  @Column('text')
  status!: string

  @Column('timestamptz', { transformer: isoInstant })
  placed_at!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  confirmed_at!: string | null

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  rescheduled_at!: string | null

  @Column('text')
  package_code!: string

  @Column('text')
  package_name!: string
}

@Entity('order_items')
@Unique('uq_order_items_1', ['order_id', 'day_sequence', 'meal_slot', 'slot_index'])
@Check('ck_order_items_1', 'day_sequence BETWEEN 1 AND 5')
@Check('ck_order_items_2', "meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')")
@Check('ck_order_items_3', 'slot_index > 0')
@Check('ck_order_items_4', "item_type IN ('DISH', 'ADDON')")
@Check('ck_order_items_5', 'quantity > 0')
@Check('ck_order_items_6', 'unit_price >= 0')
@Check('ck_order_items_7', 'position >= 0')
@Check(
  'ck_order_items_8',
  "(item_type = 'DISH' AND dish_id IS NOT NULL AND slot_index IS NOT NULL AND quantity = 1 AND add_on_product_id IS NULL) OR (item_type = 'ADDON' AND add_on_product_id IS NOT NULL AND dish_id IS NULL AND slot_index IS NULL)",
)
export class OrderItemsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_id!: string

  @ManyToOne('OrdersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_id', foreignKeyConstraintName: 'fk_order_items_order' })
  order_relation?: OrdersEntity | null

  @Column('integer')
  day_sequence!: number

  @Column('text')
  meal_slot!: string

  @Column('integer', { nullable: true })
  slot_index!: number | null

  @Column('text')
  item_type!: string

  @Column('text', { nullable: true })
  dish_id!: string | null

  @ManyToOne('DishesEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'dish_id', foreignKeyConstraintName: 'fk_order_items_dish' })
  dish_relation?: import('./catalog.entities').DishesEntity | null

  @Column('text', { nullable: true })
  add_on_product_id!: string | null

  @ManyToOne('AddOnProductsEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'add_on_product_id', foreignKeyConstraintName: 'fk_order_items_add_on_product' })
  add_on_product_relation?: import('./catalog.entities').AddOnProductsEntity | null

  @Column('integer')
  quantity!: number

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  unit_price!: number

  @Column('text', { nullable: true })
  dish_name!: string | null

  @Column('text', { nullable: true })
  add_on_name!: string | null

  @Column('integer')
  position!: number
}

@Entity('order_deliveries')
@Unique('uq_order_deliveries_1', ['delivery_code'])
@Unique('uq_order_deliveries_2', ['order_id', 'day_sequence'])
@Check('ck_order_deliveries_1', 'day_sequence BETWEEN 1 AND 5')
@Check('ck_order_deliveries_2', 'delivery_fee >= 0')
@Check(
  'ck_order_deliveries_3',
  "status IN ('SCHEDULED', 'PLANNED', 'IN_PRODUCTION', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED')",
)
export class OrderDeliveriesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_id!: string

  @ManyToOne('OrdersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_id', foreignKeyConstraintName: 'fk_order_deliveries_order' })
  order_relation?: OrdersEntity | null

  @Column('text', { nullable: true })
  delivery_day_plan_id!: string | null

  @ManyToOne('DeliveryDayPlansEntity', {
    nullable: true,
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    deferrable: 'INITIALLY DEFERRED',
  })
  @JoinColumn({
    name: 'delivery_day_plan_id',
    foreignKeyConstraintName: 'fk_order_deliveries_delivery_day_plan',
  })
  delivery_day_plan_relation?: import('./dashboard.entities').DeliveryDayPlansEntity | null

  @Column('text')
  delivery_code!: string

  @Column('integer')
  day_sequence!: number

  @Column('date')
  delivery_date!: string

  @Column('date')
  original_delivery_date!: string

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  delivery_fee!: number

  @Column('text')
  status!: string
}

@Entity('payments')
@Unique('uq_payments_1', ['payos_order_code'])
@Unique('uq_payments_2', ['transaction_ref'])
@Unique('uq_payments_3', ['order_id', 'attempt'])
@Check('ck_payments_1', 'amount >= 0')
@Check('ck_payments_2', "status IN ('UNPAID', 'PAID', 'EXPIRED', 'CANCELLED')")
@Check('ck_payments_3', 'attempt > 0')
@Index('uq_payments_active_1', ['order_id'], { unique: true, where: "status IN ('UNPAID','PAID')" })
export class PaymentsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_id!: string

  @ManyToOne('OrdersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_id', foreignKeyConstraintName: 'fk_payments_order' })
  order_relation?: OrdersEntity | null

  @Column('bigint', { transformer: numericValue })
  payos_order_code!: number

  @Column('text', { nullable: true })
  payment_link_id!: string | null

  @Column('text', { nullable: true })
  transaction_ref!: string | null

  @Column('numeric', { precision: 12, scale: 0, transformer: numericValue })
  amount!: number

  @Column('text')
  status!: string

  @Column('timestamptz', { transformer: isoInstant })
  expires_at!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  paid_at!: string | null

  @Column('integer', { default: 1 })
  attempt!: number
}

@Entity('reviews')
@Unique('uq_reviews_1', ['order_delivery_id'])
@Check('ck_reviews_1', 'rating BETWEEN 1 AND 5')
export class ReviewsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_delivery_id!: string

  @ManyToOne('OrderDeliveriesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_delivery_id', foreignKeyConstraintName: 'fk_reviews_order_delivery' })
  order_delivery_relation?: OrderDeliveriesEntity | null

  @Column('text')
  customer_profile_id!: string

  @ManyToOne('CustomerProfilesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'customer_profile_id', foreignKeyConstraintName: 'fk_reviews_customer_profile' })
  customer_profile_relation?: import('./account.entities').CustomerProfilesEntity | null

  @Column('integer')
  rating!: number

  @Column('text', { nullable: true })
  comment!: string | null

  @Column('timestamptz', { transformer: isoInstant })
  created_at!: string
}
