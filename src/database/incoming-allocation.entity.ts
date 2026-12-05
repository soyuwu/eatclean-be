import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { numericValue } from './values'

@Entity('incoming_stock_allocations')
@Unique('uq_incoming_plan_item', ['delivery_day_plan_id', 'purchase_order_item_id'])
@Check('ck_incoming_quantity', 'outstanding_qty >= 0')
export class IncomingStockAllocationEntity {
  @PrimaryColumn('text') id!: string
  @Column('text') delivery_day_plan_id!: string
  @Column('text') purchase_order_item_id!: string
  @Column('numeric', { transformer: numericValue }) outstanding_qty!: number
  @ManyToOne('DeliveryDayPlansEntity', { nullable: false, onUpdate: 'CASCADE', onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'delivery_day_plan_id', foreignKeyConstraintName: 'fk_incoming_plan' })
  plan?: import('./dashboard.entities').DeliveryDayPlansEntity
  @ManyToOne('PurchaseOrderItemsEntity', { nullable: false, onUpdate: 'CASCADE', onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'purchase_order_item_id', foreignKeyConstraintName: 'fk_incoming_po_item' })
  item?: import('./inventory.entities').PurchaseOrderItemsEntity
}
