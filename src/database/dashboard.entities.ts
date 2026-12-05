import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant, numericValue } from './values'

@Entity('delivery_day_plans')
@Unique('uq_delivery_day_plans_1', ['delivery_date'])
@Check('ck_delivery_day_plans_1', 'total_deliveries >= 0')
@Check('ck_delivery_day_plans_2', 'total_meals >= 0')
@Check('ck_delivery_day_plans_3', "status IN ('OPEN', 'LOCKED', 'CLOSED')")
export class DeliveryDayPlansEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('date')
  delivery_date!: string

  @Column('timestamptz', { transformer: isoInstant })
  cutoff_at!: string

  @Column('integer')
  total_deliveries!: number

  @Column('integer')
  total_meals!: number

  @Column('text')
  status!: string

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  locked_at!: string | null
}

@Entity('delivery_day_plan_materials')
@Unique('uq_delivery_day_plan_materials_1', ['delivery_day_plan_id', 'ingredient_id'])
@Check('ck_delivery_day_plan_materials_1', 'net_qty >= 0')
@Check('ck_delivery_day_plan_materials_2', 'gross_qty >= 0')
@Check('ck_delivery_day_plan_materials_3', 'to_buy_qty >= 0')
@Check('ck_delivery_day_plan_materials_4', 'available_stock_qty >= 0')
@Check('ck_delivery_day_plan_materials_5', 'incoming_qty >= 0')
@Check('ck_delivery_day_plan_materials_6', 'yield_rate > 0 AND yield_rate <= 1')
export class DeliveryDayPlanMaterialsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  delivery_day_plan_id!: string

  @ManyToOne('DeliveryDayPlansEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'delivery_day_plan_id',
    foreignKeyConstraintName: 'fk_delivery_day_plan_materials_delivery_day_plan',
  })
  delivery_day_plan_relation?: DeliveryDayPlansEntity | null

  @Column('text')
  ingredient_id!: string

  @ManyToOne('IngredientsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'ingredient_id',
    foreignKeyConstraintName: 'fk_delivery_day_plan_materials_ingredient',
  })
  ingredient_relation?: import('./inventory.entities').IngredientsEntity | null

  @Column('numeric', { transformer: numericValue })
  net_qty!: number

  @Column('numeric', { transformer: numericValue })
  gross_qty!: number

  @Column('numeric', { transformer: numericValue })
  to_buy_qty!: number

  @Column('numeric', { transformer: numericValue })
  available_stock_qty!: number

  @Column('numeric', { transformer: numericValue })
  incoming_qty!: number

  @Column('numeric', { transformer: numericValue })
  yield_rate!: number
}

@Entity('stock_reservations')
@Unique('uq_stock_reservations_1', ['delivery_day_plan_id', 'inventory_lot_id'])
@Check('ck_stock_reservations_1', 'reserved_qty >= 0')
export class StockReservationsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  delivery_day_plan_id!: string

  @ManyToOne('DeliveryDayPlansEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'delivery_day_plan_id',
    foreignKeyConstraintName: 'fk_stock_reservations_delivery_day_plan',
  })
  delivery_day_plan_relation?: DeliveryDayPlansEntity | null

  @Column('text')
  inventory_lot_id!: string

  @ManyToOne('InventoryLotsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'inventory_lot_id', foreignKeyConstraintName: 'fk_stock_reservations_inventory_lot' })
  inventory_lot_relation?: import('./inventory.entities').InventoryLotsEntity | null

  @Column('numeric', { transformer: numericValue })
  reserved_qty!: number

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  released_at!: string | null
}

export { IncomingStockAllocationEntity } from './incoming-allocation.entity'
