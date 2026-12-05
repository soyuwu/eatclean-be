import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant, numericValue } from './values'

@Entity('ingredients')
@Unique('uq_ingredients_1', ['name'])
@Check('ck_ingredients_1', "category IN ('FRESH', 'DRY', 'PACKAGING')")
@Check('ck_ingredients_2', 'yield_rate > 0 AND yield_rate <= 1')
@Check('ck_ingredients_3', 'purchase_pack_size > 0')
@Check('ck_ingredients_4', 'safety_stock_qty >= 0')
export class IngredientsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  name!: string

  @Column('text')
  unit!: string

  @Column('text', { default: () => "'FRESH'" })
  category!: string

  @Column('numeric', { default: 1, transformer: numericValue })
  yield_rate!: number

  @Column('numeric', { default: 1, transformer: numericValue })
  purchase_pack_size!: number

  @Column('numeric', { default: 0, transformer: numericValue })
  safety_stock_qty!: number
}

@Entity('suppliers')
export class SuppliersEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  name!: string

  @Column('text', { nullable: true })
  email!: string | null

  @Column('text', { nullable: true })
  phone!: string | null

  @Column('text', { nullable: true })
  address!: string | null

  @Column('boolean', { default: () => 'false' })
  is_paused!: boolean
}

@Entity('purchase_orders')
@Unique('uq_purchase_orders_1', ['po_code'])
@Check('ck_purchase_orders_1', "po_type IN ('FRESH', 'DRY_PACKAGING')")
@Check(
  'ck_purchase_orders_2',
  "status IN ('DRAFT', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED')",
)
@Check('ck_purchase_orders_3', "shortage_resolution IN ('EMERGENCY_PO', 'SHORTAGE_P6')")
export class PurchaseOrdersEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  po_code!: string

  @Column('text')
  supplier_id!: string

  @ManyToOne('SuppliersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id', foreignKeyConstraintName: 'fk_purchase_orders_supplier' })
  supplier_relation?: SuppliersEntity | null

  @Column('text', { nullable: true })
  delivery_day_plan_id!: string | null

  @ManyToOne('DeliveryDayPlansEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'delivery_day_plan_id',
    foreignKeyConstraintName: 'fk_purchase_orders_delivery_day_plan',
  })
  delivery_day_plan_relation?: import('./dashboard.entities').DeliveryDayPlansEntity | null

  @Column('text', { nullable: true })
  approved_by_user_id!: string | null

  @ManyToOne('UsersEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'approved_by_user_id',
    foreignKeyConstraintName: 'fk_purchase_orders_approved_by_user',
  })
  approved_by_user_relation?: import('./auth.entities').UsersEntity | null

  @Column('text')
  po_type!: string

  @Column('text')
  status!: string

  @Column('date', { nullable: true })
  expected_date!: string | null

  @Column('timestamptz', { nullable: true, transformer: isoInstant })
  sent_at!: string | null

  @Column('text', { nullable: true })
  shortage_resolution!: string | null
}

@Entity('purchase_order_items')
@Check('ck_purchase_order_items_1', 'ordered_qty > 0')
@Check('ck_purchase_order_items_2', 'unit_price >= 0')
export class PurchaseOrderItemsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  purchase_order_id!: string

  @ManyToOne('PurchaseOrdersEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'purchase_order_id',
    foreignKeyConstraintName: 'fk_purchase_order_items_purchase_order',
  })
  purchase_order_relation?: PurchaseOrdersEntity | null

  @Column('text')
  ingredient_id!: string

  @ManyToOne('IngredientsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'ingredient_id', foreignKeyConstraintName: 'fk_purchase_order_items_ingredient' })
  ingredient_relation?: IngredientsEntity | null

  @Column('numeric', { transformer: numericValue })
  ordered_qty!: number

  @Column('numeric', { precision: 12, scale: 0, nullable: true, transformer: numericValue })
  unit_price!: number | null

  @Column('text')
  default_lot_code!: string

  @Column('date')
  default_expiry_date!: string
}

@Entity('inventory_lots')
@Unique('uq_inventory_lots_1', ['ingredient_id', 'lot_code'])
@Check('ck_inventory_lots_1', 'received_qty > 0')
@Check('ck_inventory_lots_2', 'quantity_on_hand >= 0')
@Check('ck_inventory_lots_3', 'quantity_on_hand <= received_qty')
export class InventoryLotsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  ingredient_id!: string

  @ManyToOne('IngredientsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'ingredient_id', foreignKeyConstraintName: 'fk_inventory_lots_ingredient' })
  ingredient_relation?: IngredientsEntity | null

  @Column('text', { nullable: true })
  purchase_order_item_id!: string | null

  @ManyToOne('PurchaseOrderItemsEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'purchase_order_item_id',
    foreignKeyConstraintName: 'fk_inventory_lots_purchase_order_item',
  })
  purchase_order_item_relation?: PurchaseOrderItemsEntity | null

  @Column('text')
  lot_code!: string

  @Column('numeric', { transformer: numericValue })
  received_qty!: number

  @Column('numeric', { transformer: numericValue })
  quantity_on_hand!: number

  @Column('timestamptz', { transformer: isoInstant })
  received_at!: string

  @Column('date')
  expiry_date!: string
}

@Entity('stock_movements')
@Check(
  'ck_stock_movements_1',
  "reason IN ('RECEIPT', 'ISSUE_TO_KITCHEN', 'DISCARD_EXPIRED', 'DISCARD_DAMAGED')",
)
@Check('ck_stock_movements_2', 'qty > 0')
export class StockMovementsEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  inventory_lot_id!: string

  @ManyToOne('InventoryLotsEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'inventory_lot_id', foreignKeyConstraintName: 'fk_stock_movements_inventory_lot' })
  inventory_lot_relation?: InventoryLotsEntity | null

  @Column('text', { nullable: true })
  production_batch_id!: string | null

  @ManyToOne('ProductionBatchesEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({
    name: 'production_batch_id',
    foreignKeyConstraintName: 'fk_stock_movements_production_batch',
  })
  production_batch_relation?: import('./fulfillment.entities').ProductionBatchesEntity | null

  @Column('text', { nullable: true })
  created_by_user_id!: string | null

  @ManyToOne('UsersEntity', { nullable: true, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'created_by_user_id', foreignKeyConstraintName: 'fk_stock_movements_created_by_user' })
  created_by_user_relation?: import('./auth.entities').UsersEntity | null

  @Column('text')
  reason!: string

  @Column('numeric', { transformer: numericValue })
  qty!: number

  @Column('timestamptz', { transformer: isoInstant })
  moved_at!: string
}
