import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant, numericValue } from './values'

@Entity('production_batches')
@Unique('uq_production_batches_1', ['delivery_day_plan_id', 'dish_id', 'portion_factor', 'meal_slot'])
@Check('ck_production_batches_1', 'portion_factor > 0')
@Check('ck_production_batches_2', 'planned_portions > 0')
@Check('ck_production_batches_3', "status IN ('PLANNED', 'IN_PROGRESS', 'QC_PASSED', 'PORTIONED')")
@Check('ck_production_batches_4', "meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')")
@Check('ck_production_batches_5', 'kcal >= 0')
@Check('ck_production_batches_6', 'protein_g >= 0')
@Check('ck_production_batches_7', 'carb_g >= 0')
@Check('ck_production_batches_8', 'fat_g >= 0')
@Check('ck_production_batches_9', 'shelf_life_days > 0')
export class ProductionBatchesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  delivery_day_plan_id!: string

  @ManyToOne('DeliveryDayPlansEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'delivery_day_plan_id',
    foreignKeyConstraintName: 'fk_production_batches_delivery_day_plan',
  })
  delivery_day_plan_relation?: import('./dashboard.entities').DeliveryDayPlansEntity | null

  @Column('text')
  dish_id!: string

  @ManyToOne('DishesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'dish_id', foreignKeyConstraintName: 'fk_production_batches_dish' })
  dish_relation?: import('./catalog.entities').DishesEntity | null

  @Column('numeric', { transformer: numericValue })
  portion_factor!: number

  @Column('integer')
  planned_portions!: number

  @Column('text')
  status!: string

  @Column('numeric', { nullable: true, transformer: numericValue })
  core_temp_c!: number | null

  @Column('text', { nullable: true })
  qc_note!: string | null

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  cooked_at!: string | null

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  qc_checked_at!: string | null

  @Column('date', { nullable: true })
  expiry_date!: string | null

  @Column('text')
  meal_slot!: string

  @Column('text')
  dish_name!: string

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
}

@Entity('production_batch_requirements')
@Unique('uq_production_batch_requirements_1', ['production_batch_id', 'ingredient_id'])
@Check('ck_production_batch_requirements_1', 'required_qty > 0')
export class ProductionBatchRequirementsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  production_batch_id!: string

  @ManyToOne('ProductionBatchesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'production_batch_id', foreignKeyConstraintName: 'fk_batch_requirements_batch' })
  production_batch_relation?: ProductionBatchesEntity | null

  @Column('text')
  ingredient_id!: string

  @ManyToOne('IngredientsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'ingredient_id', foreignKeyConstraintName: 'fk_batch_requirements_ingredient' })
  ingredient_relation?: import('./inventory.entities').IngredientsEntity | null

  @Column('numeric', { transformer: numericValue })
  required_qty!: number
}

@Entity('batch_material_lots')
@Unique('uq_batch_material_lots_1', ['production_batch_id', 'inventory_lot_id'])
@Check('ck_batch_material_lots_1', 'used_qty > 0')
export class BatchMaterialLotsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  production_batch_id!: string

  @ManyToOne('ProductionBatchesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'production_batch_id',
    foreignKeyConstraintName: 'fk_batch_material_lots_production_batch',
  })
  production_batch_relation?: ProductionBatchesEntity | null

  @Column('text')
  inventory_lot_id!: string

  @ManyToOne('InventoryLotsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'inventory_lot_id', foreignKeyConstraintName: 'fk_batch_material_lots_inventory_lot' })
  inventory_lot_relation?: import('./inventory.entities').InventoryLotsEntity | null

  @Column('numeric', { transformer: numericValue })
  used_qty!: number
}

@Entity('cold_storage_slots')
@Unique('uq_cold_storage_slots_1', ['delivery_day_plan_id', 'code'])
@Check('ck_cold_storage_slots_1', 'capacity_bags >= 0')
export class ColdStorageSlotsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  code!: string

  @Column('text')
  delivery_zone_id!: string

  @ManyToOne('DeliveryZonesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'delivery_zone_id', foreignKeyConstraintName: 'fk_cold_storage_slots_delivery_zone' })
  delivery_zone_relation?: import('./catalog.entities').DeliveryZonesEntity | null

  @Column('integer')
  capacity_bags!: number

  @Column('text')
  delivery_day_plan_id!: string

  @ManyToOne('DeliveryDayPlansEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'delivery_day_plan_id',
    foreignKeyConstraintName: 'fk_cold_storage_slots_delivery_day_plan',
  })
  delivery_day_plan_relation?: import('./dashboard.entities').DeliveryDayPlansEntity | null
}

@Entity('order_packings')
@Unique('uq_order_packings_1', ['order_delivery_id'])
export class OrderPackingsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_delivery_id!: string

  @ManyToOne('OrderDeliveriesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_delivery_id', foreignKeyConstraintName: 'fk_order_packings_order_delivery' })
  order_delivery_relation?: import('./orders.entities').OrderDeliveriesEntity | null

  @Column('text', { nullable: true })
  packed_by_user_id!: string | null

  @ManyToOne('UsersEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'packed_by_user_id', foreignKeyConstraintName: 'fk_order_packings_packed_by_user' })
  packed_by_user_relation?: import('./auth.entities').UsersEntity | null

  @Column('text', { nullable: true })
  cold_storage_slot_id!: string | null

  @ManyToOne('ColdStorageSlotsEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'cold_storage_slot_id',
    foreignKeyConstraintName: 'fk_order_packings_cold_storage_slot',
  })
  cold_storage_slot_relation?: ColdStorageSlotsEntity | null

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  packed_at!: string | null
}

@Entity('order_packing_items')
@Unique('uq_order_packing_items_1', ['order_packing_id', 'order_item_id'])
@Check('ck_order_packing_items_1', 'NOT (is_checked AND is_missing)')
export class OrderPackingItemsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_packing_id!: string

  @ManyToOne('OrderPackingsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_packing_id', foreignKeyConstraintName: 'fk_order_packing_items_order_packing' })
  order_packing_relation?: OrderPackingsEntity | null

  @Column('text')
  order_item_id!: string

  @ManyToOne('OrderItemsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_item_id', foreignKeyConstraintName: 'fk_order_packing_items_order_item' })
  order_item_relation?: import('./orders.entities').OrderItemsEntity | null

  @Column('boolean', { default: () => 'false' })
  is_checked!: boolean

  @Column('boolean', { default: () => 'false' })
  is_missing!: boolean
}

@Entity('carriers')
@Unique('uq_carriers_1', ['code'])
export class CarriersEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  code!: string

  @Column('text')
  name!: string

  @Column('boolean')
  is_active!: boolean
}

@Entity('shipments')
@Unique('uq_shipments_1', ['tracking_code'])
@Unique('uq_shipments_2', ['order_delivery_id', 'is_active'])
@Check('ck_shipments_1', 'fee >= 0')
@Check(
  'ck_shipments_2',
  "status IN ('BOOKED', 'ASSIGNING', 'ACCEPTED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED')",
)
@Check('ck_shipments_3', 'api_retry_count >= 0')
@Check('ck_shipments_4', 'is_active IS DISTINCT FROM false')
export class ShipmentsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  order_delivery_id!: string

  @ManyToOne('OrderDeliveriesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'order_delivery_id', foreignKeyConstraintName: 'fk_shipments_order_delivery' })
  order_delivery_relation?: import('./orders.entities').OrderDeliveriesEntity | null

  @Column('text')
  carrier_id!: string

  @ManyToOne('CarriersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'carrier_id', foreignKeyConstraintName: 'fk_shipments_carrier' })
  carrier_relation?: CarriersEntity | null

  @Column('text')
  tracking_code!: string

  @Column('numeric', { precision: 12, scale: 0, default: 0, transformer: numericValue })
  fee!: number

  @Column('boolean', { default: () => 'true' })
  is_simulated!: boolean

  @Column('boolean', { nullable: true, default: () => 'true' })
  is_active!: boolean | null

  @Column('text')
  status!: string

  @Column('timestamptz', { default: () => 'now()', transformer: isoInstant })
  booked_at!: string

  @Column('text', { nullable: true })
  rebooked_from_tracking_code!: string | null

  @Column('integer', { default: 0 })
  api_retry_count!: number

  @Column('text', { nullable: true })
  api_last_error!: string | null
}

@Entity('shipment_events')
@Unique('uq_shipment_events_1', ['shipment_id', 'external_event_id'])
export class ShipmentEventsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  shipment_id!: string

  @ManyToOne('ShipmentsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'shipment_id', foreignKeyConstraintName: 'fk_shipment_events_shipment' })
  shipment_relation?: ShipmentsEntity | null

  @Column('text')
  external_event_id!: string

  @Column('text')
  status!: string

  @Column('text')
  raw_payload!: string

  @Column('timestamptz', { transformer: isoInstant })
  occurred_at!: string

  @Column('timestamptz', { transformer: isoInstant })
  received_at!: string
}
